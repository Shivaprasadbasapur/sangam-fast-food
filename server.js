require('dotenv').config(); const express = require('express'), mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken'), crypto = require('crypto'); const app = express();
// Delivery charge in rupees for home delivery (0 = free). Set DELIVERY_CHARGE in .env to change it.
const DELIVERY_CHARGE = Math.max(0, Number(process.env.DELIVERY_CHARGE) || 0);
// Fixed opening hours (India time, IST). Default 4:00 AM to 10:00 PM; change in .env.
const hourEnv = (v, d) => { let n = Number(v); return v !== undefined && v !== '' && Number.isInteger(n) && n >= 0 && n <= 24 ? n : d };
let OPEN_HOUR = hourEnv(process.env.OPEN_HOUR, 4), CLOSE_HOUR = hourEnv(process.env.CLOSE_HOUR, 22);
if (OPEN_HOUR >= CLOSE_HOUR) { OPEN_HOUR = 4; CLOSE_HOUR = 22 }
const hourLabel = h => `${h % 12 || 12}:00 ${h < 12 || h === 24 ? 'AM' : 'PM'}`;
// Two modes. "auto": open from OPEN_HOUR:00 until the end of the CLOSE_HOUR:00 minute (one minute later it is closed),
// and the owner can extend today's closing time. "manual": the owner opens or closes the hotel by hand, hours are ignored.
const closeInstant = ist => Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), CLOSE_HOUR, 1) - 330 * 60000;
function hoursInfo(shop) {
  const now = Date.now(), ist = new Date(now + 330 * 60000), mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const mode = shop?.mode === 'manual' ? 'manual' : 'auto';
  const scheduledOpen = mins >= OPEN_HOUR * 60 && mins <= CLOSE_HOUR * 60;
  const ext = shop?.extendUntil ? new Date(shop.extendUntil).getTime() : 0;
  const extendedUntil = mode === 'auto' && ext > now ? new Date(ext).toISOString() : null;
  const open = mode === 'manual' ? !!shop?.open : (scheduledOpen || !!extendedUntil);
  let nextOpenAt = null;
  if (!open && mode === 'auto') { let t = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), OPEN_HOUR) - 330 * 60000; if (mins > CLOSE_HOUR * 60) t += 86400000; nextOpenAt = new Date(t).toISOString() }
  return { mode, scheduledOpen, open, manualOpen: !!shop?.open, extendedUntil, openLabel: hourLabel(OPEN_HOUR), closeLabel: hourLabel(CLOSE_HOUR), nextOpenAt };
}

app.use(express.json()); app.use(express.static('public')); const S = mongoose.Schema; const User = mongoose.model('User', new S({ role: String, name: String, email: { type: String, unique: true }, password: String, phone: String, address: String, vehicle: String, active: { type: Boolean, default: true }, tokenVersion: { type: Number, default: 0 }, favorites: [String], cart: Array, addresses: [String], rewardHistory: Array, points: { type: Number, default: 0 } })); const Item = mongoose.model('Item', new S({ name: String, category: String, half: Number, full: Number, available: Boolean, deleted: Boolean, description: String, recipe: Array, featured: Boolean })); const Shop = mongoose.model('Shop', new S({ open: Boolean, maintenance: Boolean, mode: { type: String, default: 'auto' }, extendUntil: Date })); const Order = mongoose.model('Order', new S({ customer: String, customerName: String, phone: String, address: String, items: Array, total: Number, subtotal: Number, discount: Number, priority: Boolean, method: String, paid: Boolean, paymentStatus: String, paymentRef: String, paidAt: Date, deliveryCharge: Number, status: String, partner: String, partnerName: String, deadline: Date, rating: Number, comment: String, events: Array, pointsUsed: Number, deliveryType: String, instructions: String, coupon: String, cancelRequest: String, cancelDecision: String, response: String, requestKey: String, scratchClaimed: Boolean, scratchPoints: Number, stage: String, stageEnds: Date, payHash: String, payTries: Number, payResends: Number, payNo: String, refundDue: Boolean, deliveryCodeHash: String, deliveryCodeExpires: Date, deliveryCodeAttempts: Number, deliveryCodeResends: Number, deliveryCodeSentAt: Date, deliveryCodeVerified: Boolean, deliveryCodeVerifiedAt: Date, deliveryCodeEmail: String, deliveryCodeDev: String, stockPlan: Array }, { timestamps: true })); Order.schema.index({ customer: 1, requestKey: 1 }, { unique: true, partialFilterExpression: { requestKey: { $type: 'string' } } }); const Ingredient = mongoose.model('Ingredient', new S({ name: { type: String, unique: true }, unit: String, stock: Number })); const Coupon = mongoose.model('Coupon', new S({ code: { type: String, unique: true }, value: Number, min: Number, active: Boolean })); const Audit = mongoose.model('Audit', new S({ actor: String, action: String, detail: String, at: { type: Date, default: Date.now } }));
// Separate "payments" collection: one record per paid/pending order payment. The same fields also stay on the order for the screens.
const Payment = mongoose.model('Payment', new S({ order: { type: String, unique: true, index: true }, orderCode: String, customer: String, customerName: String, phone: String, method: String, amount: Number, status: String, transactionRef: String, paidAt: Date, orderStatus: String }, { timestamps: true }), 'payments');
async function syncPayment(o) {
  if (!o || !o.method) return;
  const key = String(o._id), paid = !!o.paid, old = await Payment.findOne({ order: key }).lean();
  await Payment.updateOne({ order: key }, { $set: { orderCode: '#' + key.slice(-8).toUpperCase(), customer: o.customer, customerName: o.customerName, phone: o.phone, method: o.method, amount: o.total, status: paid ? 'Paid' : 'Pending', transactionRef: o.paymentRef || '', paidAt: old?.paidAt || o.paidAt || (paid ? new Date() : null), orderStatus: o.status } }, { upsert: true });
}
// ---- Delivery verification code ----
// When the delivery boy reaches the customer, a 6-digit code is e-mailed to the customer only. The customer types it in the app;
// only then can the delivery boy confirm the delivery. The code is stored hashed and is never sent to the delivery boy or owner.
const CODE_MAX_TRIES = 4, CODE_MAX_RESENDS = 3, CODE_MINUTES = 30;
const nodemailer = require('nodemailer');
const SMTP_PORT = Number(process.env.SMTP_PORT) || 465;
const mailer = process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS ? nodemailer.createTransport({ host: process.env.SMTP_HOST, port: SMTP_PORT, secure: SMTP_PORT === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000 }) : null;
if (mailer) mailer.verify().then(() => console.log('Email is ready: delivery codes will be e-mailed.'), e => console.error('Email setup problem (delivery and payment codes will NOT reach customers):', e.message));
else console.log('Email is not set up (no SMTP_* in .env): codes cannot be sent. Run "npm run test-email" after setting it up.');
const codeHash = (orderId, code) => crypto.createHmac('sha256', secret).update(orderId + ':' + code).digest('hex');
const codePending = o => !!o.deliveryCodeHash && !o.deliveryCodeVerified;
async function issueDeliveryCode(o) {
  const code = String(crypto.randomInt(100000, 1000000));
  o.deliveryCodeHash = codeHash(String(o._id), code); o.deliveryCodeExpires = new Date(Date.now() + CODE_MINUTES * 60000); o.deliveryCodeAttempts = 0; o.deliveryCodeSentAt = new Date(); o.deliveryCodeVerified = false; o.deliveryCodeDev = ''; o.deliveryCodeEmail = 'none';
  const cust = await User.findById(o.customer), short = '#' + String(o._id).slice(-8).toUpperCase();

  if (process.env.RESEND_API_KEY && cust?.email) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: 'Sangam SmartBite <onboarding@resend.dev>',
          to: [cust.email],
          subject: `Your Sangam delivery code for order ${short}`,
          text: `Hi ${cust.name || ''},

Your delivery boy has reached you. Your delivery code is ${code}.
Enter it in the app when you receive order ${short}.
Do not share it with anyone else. It is valid for ${CODE_MINUTES} minutes.

Sangam Fast Food`,
          html: `<p>Hi ${esc(cust.name || '')},</p>
        <p>Your delivery boy has reached you. Your delivery code is:</p>
        <p style="font-size:32px;letter-spacing:6px;font-weight:bold">${code}</p>
        <p>Enter it in the app when you receive order <b>${short}</b>.
        Do not share it with anyone else. It is valid for ${CODE_MINUTES} minutes.</p>
        <p>Sangam Fast Food</p>`
        })
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Resend email failed');

      o.deliveryCodeEmail = 'sent';
    } catch (e) {
      console.error('Delivery code e-mail failed:', e.message);
      o.deliveryCodeEmail = 'failed';
      o.deliveryCodeDev = '';
    }
  } else {
    o.deliveryCodeEmail = 'notset';
    o.deliveryCodeDev = '';
  }

  function esc(t) { return String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])) }
  // What each person may see of an order: nobody gets the hash; only the customer can ever see a code that could not be e-mailed.
  function pubOrder(o, viewer) {
    const x = o.toObject ? o.toObject() : { ...o };
    delete x.payHash; if (x.stageEnds) x.stageLeft = Math.max(0, Math.round((new Date(x.stageEnds) - Date.now() - 30000) / 1000));
    if (x.deliveryCodeHash || x.deliveryCodeVerified) {
      const info = { verified: !!x.deliveryCodeVerified };
      if (viewer.role !== 'owner' && !info.verified) Object.assign(info, { attemptsLeft: Math.max(0, CODE_MAX_TRIES - (x.deliveryCodeAttempts || 0)), resendsLeft: Math.max(0, CODE_MAX_RESENDS - (x.deliveryCodeResends || 0)), expiresAt: x.deliveryCodeExpires, email: x.deliveryCodeEmail, devCode: undefined });
      x.codeInfo = info;
    }
    for (const k of ['deliveryCodeHash', 'deliveryCodeDev', 'deliveryCodeAttempts', 'deliveryCodeResends', 'deliveryCodeExpires', 'deliveryCodeSentAt', 'deliveryCodeEmail', 'deliveryCodeVerified', 'deliveryCodeVerifiedAt']) delete x[k];
    return x;
  }
  let tail = Promise.resolve(); const secret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'); const safe = u => ({ id: u.id, role: u.role, name: u.name, email: u.email, phone: u.phone, address: u.address, vehicle: u.vehicle, points: u.points, favorites: u.favorites || [], cart: u.cart || [], addresses: u.addresses || [], rewardHistory: u.rewardHistory || [] }); const fail = (res, msg) => res.status(400).json({ error: msg }); const wrap = f => (req, res, next) => Promise.resolve(f(req, res, next)).catch(next); const attempts = new Map(); app.post('/api/auth', (req, res, next) => { let k = req.ip, now = Date.now(), v = attempts.get(k); if (!v || now - v.at > 600000) v = { at: now, n: 0 }; v.n++; attempts.set(k, v); if (v.n > 30) return res.status(429).json({ error: 'Too many sign-in attempts; try again later' }); next() }, wrap(async (req, res) => { let { email, password, role, name, signup } = req.body; email = String(email || '').trim().toLowerCase(); if (!['customer', 'owner', 'delivery'].includes(role) || !/^\S+@\S+\.\S+$/.test(email) || !password) return fail(res, 'Valid email and password required'); let u = await User.findOne({ email }); if (signup) { if (role !== 'customer' || u || !name || password.length < 6) return fail(res, 'Invalid registration or account exists (minimum 6 character password)'); u = await User.create({ email, role, name, password: await bcrypt.hash(password, 10) }); } if (!u || u.active === false || u.role !== role || !await bcrypt.compare(password, u.password)) return fail(res, 'Invalid credentials'); res.json({ token: jwt.sign({ id: u.id, v: u.tokenVersion || 0 }, secret, { expiresIn: '12h' }), user: safe(u) }); })); app.use('/api', wrap(async (req, res, next) => { try { let claims = jwt.verify((req.headers.authorization || '').split(' ')[1], secret); req.user = await User.findById(claims.id); if (!req.user || req.user.active === false || (claims.v || 0) !== (req.user.tokenVersion || 0)) throw Error(); next(); } catch { res.status(401).json({ error: 'Please sign in' }); } })); app.use('/api', (req, res, next) => { if (req.method === 'GET') return next(); let release; let prior = tail; tail = new Promise(r => release = r); prior.then(() => { res.once('finish', release); res.once('close', release); next() }); }); const role = (r, f) => wrap(async (req, res) => req.user.role === r ? f(req, res) : res.status(403).json({ error: 'Not permitted' })); app.get('/api/state', wrap(async (req, res) => { let u = req.user; let filter = u.role === 'owner' ? { status: { $ne: 'Awaiting payment' } } : u.role === 'customer' ? { customer: u.id } : { $or: [{ partner: u.id }, { status: 'Ready', partner: null, deliveryType: { $ne: 'pickup' } }] }; let orders = await Order.find(filter).sort({ priority: -1, createdAt: 1 }).lean(); if (u.role === 'delivery') orders = orders.map(o => o.partner === u.id ? o : { _id: o._id, status: o.status, priority: o.priority, total: o.total, createdAt: o.createdAt }); orders = orders.map(o => pubOrder(o, u)); let shopDoc = await Shop.findOne(), hours = hoursInfo(shopDoc), shopOut = u.role === 'owner' ? shopDoc : { ...(shopDoc.toObject ? shopDoc.toObject() : shopDoc), open: hours.open }; if (u.role !== 'delivery') { let drivers = await User.find({ role: 'delivery' }).select('name phone vehicle').lean(), dm = Object.fromEntries(drivers.map(d => [String(d._id), d])); orders = orders.map(o => o.partner && dm[String(o.partner)] ? { ...o, partnerInfo: { name: dm[String(o.partner)].name, phone: (u.role === 'customer' && ['Delivered', 'Cancelled', 'Rejected'].includes(o.status)) ? '' : (dm[String(o.partner)].phone || ''), vehicle: dm[String(o.partner)].vehicle || '' } } : o) } res.json({ user: safe(u), deliveryCharge: DELIVERY_CHARGE, menu: (u.role === 'customer' && !hours.open) ? [] : await Promise.all((await Item.find({ deleted: { $ne: true } }).lean()).map(async i => { let stock = true; for (const r of i.recipe || []) { let g = await Ingredient.findById(r.id); if (!g || g.stock < Math.min(...[r.half, r.full].filter(x => x > 0))) stock = false; } return { ...i, manualAvailable: i.available, available: i.available && stock } })), shop: shopOut, hours, offers: await Coupon.find({ active: true }).select('code value min').lean(), orders, users: u.role === 'owner' ? await User.countDocuments({ role: 'customer' }) : undefined, partners: u.role === 'owner' ? await User.find({ role: 'delivery' }).select('name email active') : undefined, customers: u.role === 'owner' ? await User.find({ role: 'customer' }).select('name email phone points') : undefined, ingredients: u.role === 'owner' ? await Ingredient.find() : undefined, coupons: u.role === 'owner' ? await Coupon.find() : undefined, audit: u.role === 'owner' ? await Audit.find().sort({ at: -1 }).limit(100) : undefined }); })); app.patch('/api/profile', wrap(async (req, res) => { for (const k of ['name', 'phone', 'address', 'vehicle']) if (typeof req.body[k] === 'string') req.user[k] = req.body[k].trim(); if (req.body.newPassword) { if (req.body.newPassword.length < 8 || !await bcrypt.compare(req.body.oldPassword || '', req.user.password)) return fail(res, 'Current password or new password invalid'); req.user.password = await bcrypt.hash(req.body.newPassword, 10); req.user.tokenVersion = (req.user.tokenVersion || 0) + 1 } await req.user.save(); res.json(safe(req.user)); })); app.post('/api/shop', role('owner', async (req, res) => {
    const { open, maintenance, mode, extendMinutes, clearExtension } = req.body, shop = await Shop.findOne(), info = hoursInfo(shop), set = {};
    if (typeof open === 'boolean') set.open = open;
    if (typeof maintenance === 'boolean') set.maintenance = maintenance;
    if (mode !== undefined) {
      if (!['auto', 'manual'].includes(mode)) return fail(res, 'Invalid mode');
      if (mode !== info.mode) { set.mode = mode; set.extendUntil = null; if (mode === 'manual' && typeof open !== 'boolean') set.open = info.open }
    }
    if (extendMinutes !== undefined) {
      if (!Number.isInteger(extendMinutes) || extendMinutes < 15 || extendMinutes > 360) return fail(res, 'Invalid extension');
      if ((set.mode || info.mode) === 'manual') return fail(res, 'Extending the closing time works in Automatic mode');
      const now = Date.now(), ist = new Date(now + 330 * 60000), ext = info.extendedUntil ? new Date(info.extendedUntil).getTime() : 0, closing = info.scheduledOpen ? closeInstant(ist) : now;
      const base = Math.max(now, closing, ext);
      set.extendUntil = new Date(Math.min(base + extendMinutes * 60000, Math.max(now, closing) + 360 * 60000));
    }
    if (clearExtension === true) set.extendUntil = null;
    await Shop.updateOne({}, { $set: set }); res.json({ ok: true });
  })); app.post('/api/menu', role('owner', async (req, res) => { let { id, name, category, half, full, available, deleted } = req.body; if (req.body.recipe !== undefined && (!Array.isArray(req.body.recipe) || req.body.recipe.some(r => !mongoose.isValidObjectId(r.id) || !Number.isFinite(r.half) || !Number.isFinite(r.full) || r.half < 0 || r.full < 0))) return fail(res, 'Invalid recipe'); if ((half != null && (!Number.isFinite(half) || half < 0)) || (full !== undefined && (!Number.isFinite(full) || full <= 0))) return fail(res, 'Invalid price'); if (id) { let changes = {}; for (let k of ['name', 'category', 'half', 'full', 'available', 'deleted', 'description', 'recipe', 'featured']) if (req.body[k] !== undefined) changes[k] = req.body[k]; await Item.findByIdAndUpdate(id, changes); } else { if (!name || !category || !(full > 0)) return fail(res, 'Name, category and positive full price required'); await Item.create({ name, category, half: half > 0 ? half : null, full, available: true }); } res.json({ ok: true }); })); app.post('/api/order', role('customer', async (req, res) => { let { cart, address, phone, priority, reward, deliveryType = 'delivery', instructions = '', coupon = '', requestKey } = req.body; let shop = await Shop.findOne(); if (requestKey) { let existing = await Order.findOne({ customer: req.user.id, requestKey }); if (existing) return res.json(existing) } if (!hoursInfo(shop).open) return fail(res, `Hotel is closed right now. We take orders from ${hourLabel(OPEN_HOUR)} to ${hourLabel(CLOSE_HOUR)}.`); if (shop.maintenance || !['delivery', 'pickup'].includes(deliveryType) || (deliveryType === 'delivery' && !address?.trim()) || !/^\d{10}$/.test(phone || '') || !Array.isArray(cart) || !cart.length) return fail(res, 'Shop must be open; address, 10 digit phone and cart required'); let items = [], subtotal = 0; let stockMap = {}; for (let c of cart) { let i = await Item.findById(c.id); if (!i || !i.available || i.deleted || !['half', 'full'].includes(c.portion) || !i[c.portion] || !Number.isInteger(c.qty) || c.qty < 1 || c.qty > 100) return fail(res, 'Invalid or unavailable item'); items.push({ id: i.id, name: i.name, portion: c.portion, qty: c.qty, price: i[c.portion] }); subtotal += i[c.portion] * c.qty; for (const r of i.recipe || []) { let q = Number(r[c.portion] || 0) * c.qty; stockMap[r.id] = (stockMap[r.id] || 0) + q; } } for (const [id, q] of Object.entries(stockMap)) { let ing = await Ingredient.findById(id); if (!ing || ing.stock < q) return fail(res, 'Insufficient ingredient stock'); } let count = await Order.countDocuments({ customer: req.user.id, status: 'Delivered' }); let discount = Math.max(count === 0 ? Math.min(50, Math.floor(subtotal * .1)) : 0, Math.floor(subtotal * (subtotal > 999 ? .1 : subtotal > 499 ? .05 : 0))); let cp = coupon ? await Coupon.findOne({ code: String(coupon).toUpperCase(), active: true }) : null; if (coupon && (!cp || subtotal < cp.min)) return fail(res, 'Coupon invalid or minimum not met'); if (cp) discount += Math.min(Math.max(0, subtotal - discount), cp.value); let pointsUsed = reward ? Math.min(Math.floor(req.user.points / 100) * 100, Math.floor(Math.max(0, subtotal - discount) / 10) * 100) : 0; discount += pointsUsed / 10; let deliveryCharge = deliveryType === 'delivery' ? DELIVERY_CHARGE : 0; let o = await Order.create({ deliveryCharge, customer: req.user.id, customerName: req.user.name, address: deliveryType === 'pickup' ? 'Self pickup' : address, phone, items, subtotal, deliveryType, instructions: String(instructions).slice(0, 300), coupon: cp?.code, requestKey, stockPlan: Object.entries(stockMap).map(([id, qty]) => ({ id, qty })), discount, total: subtotal - discount + (priority ? 30 : 0) + deliveryCharge, priority, method: '', paid: false, paymentStatus: 'Pending', status: 'Placed', pointsUsed, events: [{ status: 'Placed', at: new Date() }] }); for (const [id, q] of Object.entries(stockMap)) await Ingredient.findByIdAndUpdate(id, { $inc: { stock: -q } }); await User.updateOne({ _id: req.user.id }, { $inc: { points: -pointsUsed }, $set: { ...(deliveryType === 'delivery' ? { address } : {}), phone, cart: [] }, $push: { rewardHistory: { points: -pointsUsed, description: 'Order redemption', at: new Date() } } }); res.json(o); }));
  // Card payment is a demo. UPI is real money to the hotel's QR, so it stays Pending until the owner checks the UTR.
  require('./flow')(app, { mongoose, crypto, secret, mailer, role, fail, syncPayment, pubOrder });
  app.post('/api/pay', role('customer', async (req, res) => {
    const { id, method, utr } = req.body;
    if (!mongoose.isValidObjectId(id) || !['COD', 'UPI', 'Card'].includes(method)) return fail(res, 'Select a valid payment method');
    const order = await Order.findOne({ _id: id, customer: req.user.id });
    if (!order) return fail(res, 'Order missing');
    // Already confirmed (double click or retry): return it unchanged, never pay twice.
    if (order.status !== 'Awaiting payment') { if (order.status === 'Cancelled') return fail(res, 'This order was cancelled'); return res.json(order); }
    const shop = await Shop.findOne();
    if (!hoursInfo(shop).open || shop.maintenance) return fail(res, 'Hotel is closed right now. Pay later or cancel the order.');
    const paid = method === 'Card';
    if (method === 'UPI') {
      if (!/^\d{12}$/.test(utr || '')) return fail(res, 'Enter the 12-digit UTR number from your UPI app');
      if (await Order.exists({ paymentRef: utr, _id: { $ne: order._id } })) return fail(res, 'This UTR number was already used for another order');
    }
    const updated = await Order.findOneAndUpdate({ _id: order._id, status: 'Awaiting payment' }, {
      $set: { method, paid, paymentStatus: paid ? 'Paid' : 'Pending', status: 'Placed', ...(paid ? { paidAt: new Date(), paymentRef: 'DEMO-' + crypto.randomBytes(5).toString('hex').toUpperCase() } : {}), ...(method === 'UPI' ? { paymentRef: utr } : {}) },
      $push: { events: { status: 'Placed', at: new Date() } }
    }, { new: true });
    const finalOrder = updated || await Order.findById(order._id); await syncPayment(finalOrder); res.json(finalOrder);
  }));
  app.post('/api/action', wrap(async (req, res) => {
    let { id, action, rating, comment } = req.body, u = req.user, o = await Order.findById(id); if (!o) return fail(res, 'Order missing'); let before = o.status, next = null; if (u.role === 'owner') { if (action === 'upireceived' && o.method === 'UPI' && !o.paid && !['Cancelled', 'Rejected'].includes(before)) o.paid = true; else if (action === 'manual' && before === 'Ready' && !o.partner && o.deliveryType !== 'pickup') { let p = await User.findOne({ _id: req.body.partner, role: 'delivery', active: { $ne: false } }); if (!p) return fail(res, 'Invalid partner'); o.partner = p.id; o.partnerName = p.name; next = 'Offered' } else if (action === 'pickupcash' && before === 'Ready' && o.deliveryType === 'pickup' && o.method === 'COD') o.paid = true; else if (action === 'pickupdone' && before === 'Ready' && o.deliveryType === 'pickup' && o.paid) next = 'Delivered'; else if (action === 'reply' && o.rating) o.response = String(comment || '').slice(0, 500); else if (action === 'cancelapprove' && o.cancelRequest && !o.cancelDecision && ['Placed', 'Preparing', 'Ready'].includes(before)) { o.cancelDecision = 'Approved'; next = 'Cancelled'; o.paid = false; await User.updateOne({ _id: o.customer }, { $inc: { points: o.pointsUsed || 0 } }); for (const r of o.stockPlan || []) await Ingredient.findByIdAndUpdate(r.id, { $inc: { stock: r.qty } }) } else if (action === 'canceldecline' && o.cancelRequest && !o.cancelDecision) o.cancelDecision = 'Declined'; else if (action === 'accept' && before === 'Placed') { next = 'Preparing'; o.deadline = new Date(Date.now() + 15 * 60000); } else if (action === 'reject' && before === 'Placed') { next = 'Rejected'; o.comment = String(comment || ''); o.paid = false; for (const r of o.stockPlan || []) await Ingredient.findByIdAndUpdate(r.id, { $inc: { stock: r.qty } }); await User.updateOne({ _id: o.customer }, { $inc: { points: o.pointsUsed || 0 } }); } else if (action === 'extend' && before === 'Preparing') o.deadline = new Date(Math.max(Date.now(), +o.deadline) + 300000); else if (action === 'ready' && before === 'Preparing') next = 'Ready'; else return fail(res, 'Invalid action'); } else if (u.role === 'delivery') { if (action === 'assign' && before === 'Ready' && !o.partner && o.deliveryType !== 'pickup') { let assigned = await Order.findOneAndUpdate({ _id: id, status: 'Ready', partner: null }, { $set: { partner: u.id, partnerName: u.name, status: 'Assigned' }, $push: { events: { status: 'Assigned', at: new Date() } } }, { new: true }); return assigned ? res.json(assigned) : fail(res, 'Already assigned'); } if (o.partner !== u.id) return fail(res, 'Not assigned'); if (action === 'acceptoffer' && before === 'Offered') next = 'Assigned'; else if (action === 'declineoffer' && before === 'Offered') { o.partner = null; o.partnerName = null; next = 'Ready' } else if (action === 'pickup' && before === 'Assigned') next = 'Picked up'; else if (action === 'out' && before === 'Picked up') next = 'Out for delivery'; else if (action === 'arrive' && before === 'Out for delivery') { next = 'Reached location'; await issueDeliveryCode(o) } else if ((action === 'cash' || action === 'deliver') && before === 'Reached location' && codePending(o)) return fail(res, 'The customer has not entered the delivery code yet'); else if (action === 'cash' && before === 'Reached location' && o.method === 'COD') o.paid = true; else if (action === 'deliver' && before === 'Reached location' && o.paid) { next = 'Delivered'; } else return fail(res, 'Invalid action or payment pending'); } else if (u.role === 'customer' && o.customer === u.id && action === 'cancelunpaid' && before === 'Awaiting payment') {
      // Customer left the payment step: give back reserved stock and redeemed points.
      next = 'Cancelled';
      for (const r of o.stockPlan || []) await Ingredient.findByIdAndUpdate(r.id, { $inc: { stock: r.qty } });
      if (o.pointsUsed) await User.updateOne({ _id: o.customer }, { $inc: { points: o.pointsUsed }, $push: { rewardHistory: { points: o.pointsUsed, description: 'Unpaid order cancelled', at: new Date() } } });
    } else if (u.role === 'customer' && o.customer === u.id && action === 'cancelrequest' && ['Placed', 'Preparing', 'Ready'].includes(before) && !o.cancelRequest) { o.cancelRequest = String(comment || 'Cancellation requested').slice(0, 300) } else if (u.role === 'customer' && o.customer === u.id && action === 'scratch' && before === 'Delivered' && !o.scratchClaimed) { o.scratchClaimed = true; let n = 10 + crypto.randomInt(41); o.scratchPoints = n; await User.updateOne({ _id: o.customer }, { $inc: { points: n }, $push: { rewardHistory: { points: n, description: 'Scratch bonus', at: new Date() } } }); } else if (u.role === 'customer' && o.customer === u.id && before === 'Delivered' && action === 'feedback' && !o.rating && Number.isInteger(rating) && rating >= 1 && rating <= 5) { o.rating = rating; o.comment = String(comment || '').slice(0, 500); } else return fail(res, 'Not permitted'); if (next === 'Delivered') { let count = await Order.countDocuments({ customer: o.customer, status: 'Delivered' }), n = Math.floor(o.total / 100) * 10 + ((count + 1) % 5 === 0 ? 500 : 0); await User.updateOne({ _id: o.customer }, { $inc: { points: n }, $push: { rewardHistory: { points: n, description: 'Completed order', at: new Date() } } }); } if (next) { o.status = next; o.events.push({ status: next, at: new Date() }); } o.paymentStatus = o.paid ? 'Paid' : 'Pending'; if (o.paid && !o.paidAt) o.paidAt = new Date(); await o.save(); await syncPayment(o); if (u.role === 'owner') await Audit.create({ actor: u.email, action, detail: o.id }); res.json(pubOrder(o, u));
  })); app.post('/api/order/verify-code', role('delivery', async (req, res) => {
    const { id, code } = req.body;
    if (!mongoose.isValidObjectId(id)) return fail(res, 'Order missing');
    const typed = String(code || '').trim();
    if (!/^\d{6}$/.test(typed)) return fail(res, 'Enter the 6-digit code');
    // Count the try first (atomic), so parallel guesses cannot beat the limit.
    const o = await Order.findOneAndUpdate({ _id: id, partner: req.user.id, status: 'Reached location', deliveryCodeHash: { $exists: true, $ne: '' }, deliveryCodeVerified: { $ne: true }, deliveryCodeExpires: { $gt: new Date() }, deliveryCodeAttempts: { $lt: CODE_MAX_TRIES } }, { $inc: { deliveryCodeAttempts: 1 } }, { new: true });
    if (!o) {
      const cur = await Order.findOne({ _id: id, partner: req.user.id });
      if (!cur || cur.status !== 'Reached location' || !cur.deliveryCodeHash) return fail(res, 'No delivery code is waiting for this order');
      if (cur.deliveryCodeVerified) return res.json(pubOrder(cur, req.user));
      if (Date.now() > +cur.deliveryCodeExpires) return fail(res, 'This code has expired. Ask the customer to send a new code.');
      return fail(res, 'Too many wrong tries. Ask the customer to send a new code.');
    }
    const a = Buffer.from(codeHash(String(o._id), typed)), b = Buffer.from(o.deliveryCodeHash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      const left = Math.max(0, CODE_MAX_TRIES - o.deliveryCodeAttempts);
      return fail(res, left ? `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Wrong code. No tries left. Ask the customer to send a new code.');
    }
    o.deliveryCodeVerified = true; o.deliveryCodeVerifiedAt = new Date(); o.deliveryCodeDev = ''; o.events.push({ status: 'Delivery code verified', at: new Date() });
    await o.save(); res.json(pubOrder(o, req.user));
  }));
  app.post('/api/order/resend-code', role('customer', async (req, res) => {
    const { id } = req.body;
    if (!mongoose.isValidObjectId(id)) return fail(res, 'Order missing');
    const o = await Order.findOne({ _id: id, customer: req.user.id });
    if (!o || o.status !== 'Reached location' || !o.deliveryCodeHash || o.deliveryCodeVerified) return fail(res, 'No delivery code is waiting for this order');
    if ((o.deliveryCodeResends || 0) >= CODE_MAX_RESENDS) return fail(res, 'You have used all new-code requests. Please call the delivery boy.');
    if (Date.now() - +o.deliveryCodeSentAt < 30000) return fail(res, 'Please wait 30 seconds before asking for a new code.');
    const resends = (o.deliveryCodeResends || 0) + 1;
    await issueDeliveryCode(o); o.deliveryCodeResends = resends; await o.save(); res.json(pubOrder(o, req.user));
  }));
  app.post('/api/preferences', role('customer', async (req, res) => { for (const k of ['favorites', 'cart', 'addresses']) if (Array.isArray(req.body[k])) { let a = req.body[k]; if (k === 'cart' && a.some(c => !c || !mongoose.isValidObjectId(c.id) || !['half', 'full'].includes(c.portion) || !Number.isInteger(c.qty) || c.qty < 1 || c.qty > 100)) return fail(res, 'Invalid cart'); if (k === 'favorites' && a.some(x => typeof x !== 'string' || !mongoose.isValidObjectId(x))) return fail(res, 'Invalid favourite'); if (k === 'addresses' && a.some(x => typeof x !== 'string' || x.length > 500)) return fail(res, 'Invalid address'); req.user[k] = a.slice(0, 200); } await req.user.save(); res.json(safe(req.user)); }));
  app.post('/api/ingredient', role('owner', async (req, res) => { let { id, name, unit, stock } = req.body; if (!name || !['g', 'ml', 'piece'].includes(unit) || !Number.isFinite(stock) || stock < 0) return fail(res, 'Invalid ingredient'); if (id) await Ingredient.findByIdAndUpdate(id, { name, unit, stock }); else await Ingredient.create({ name, unit, stock }); await Audit.create({ actor: req.user.email, action: 'ingredient', detail: name }); res.json({ ok: true }); }));
  app.post('/api/coupon', role('owner', async (req, res) => { let { code, value, min, active } = req.body; code = String(code || '').trim().toUpperCase(); if (!code || !Number.isFinite(value) || value <= 0 || !Number.isFinite(min) || min < 0) return fail(res, 'Invalid coupon'); await Coupon.updateOne({ code }, { $set: { value, min, active: !!active } }, { upsert: true }); res.json({ ok: true }); }));
  app.post('/api/partner', role('owner', async (req, res) => { let { id, name, email, password, active } = req.body; if (id) { await User.updateOne({ _id: id, role: 'delivery' }, { $set: { active: !!active } }) } else { if (!name || !/^\S+@\S+\.\S+$/.test(email || '') || String(password || '').length < 8) return fail(res, 'Valid details and 8 character password required'); await User.create({ role: 'delivery', name, email: email.toLowerCase(), password: await bcrypt.hash(password, 10) }); } res.json({ ok: true }); }));
  app.use((err, req, res, next) => { console.error(err.message); res.status(400).json({ error: 'Request failed. Check input and server console.' }); }); async function start() {
    console.log("Connecting to MongoDB..."); await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/sangam_smartbite'); console.log("MongoDB connected!"); if (!await Shop.countDocuments()) await Shop.create({ open: true }); if (!await Item.countDocuments()) await Item.insertMany(require('./menu')); { const have = new Set((await Payment.find().select('order').lean()).map(p => p.order)); for (const o of await Order.find({ method: { $nin: ['', null] } })) if (!have.has(String(o._id))) await syncPayment(o) } for (let [role, email, password, name] of [['owner', process.env.OWNER_EMAIL || 'owner@sangam.com', process.env.OWNER_PASSWORD || 'Owner@123', 'Restaurant Owner'], ['delivery', process.env.DELIVERY_EMAIL || 'delivery@sangam.com', process.env.DELIVERY_PASSWORD || 'Delivery@123', 'Delivery Partner']]) if (!await User.findOne({ email })) await User.create({ role, email, password: await bcrypt.hash(password, 10), name }); console.log("Database setup finished. Starting server..."); if (process.argv.includes('--seed')) return mongoose.disconnect(); const PORT = process.env.PORT || 3000;
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT}`);
    });
  } start().catch(e => { console.error(e.message); process.exit(1) });
