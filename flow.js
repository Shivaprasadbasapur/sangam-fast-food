
// Order first, pay after the owner accepts. Stages of an 'Accepted' order: choose -> code -> scan -> claimed -> paycode.
module.exports = (app, { mongoose, crypto, secret, mailer, role, fail, syncPayment, pubOrder }) => {
  const M = n => mongoose.model(n), GRACE = 30000, TRIES = 3;
  const LIMIT = { choose: 60, code: 90, scan: 120 };

  const hash = (id, c) =>
    crypto.createHmac('sha256', secret).update('pay:' + id + ':' + c).digest('hex');

  const six = () => String(crypto.randomInt(100000, 1000000));
  const tag = o => '#' + String(o._id).slice(-8).toUpperCase();

  function setStage(o, stage) {
    o.stage = stage;
    o.stageEnds = LIMIT[stage]
      ? new Date(Date.now() + LIMIT[stage] * 1000 + GRACE)
      : null;

    if (stage === 'paycode') {
      o.stageEnds = new Date(Date.now() + 600000);
    }
  }

  // Send emails using Resend API
  async function mail(o, subject, text) {
    const u = await M('User').findById(o.customer);

    if (!process.env.RESEND_API_KEY || !u?.email) {
      console.error('Payment email not sent: Resend API key or customer email missing.');
      return false;
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: 'Sangam SmartBite <onboarding@resend.dev>',
          to: [u.email],
          subject: `${subject} - order ${tag(o)}`,
          text: `Hi ${u.name || ''},

${text}

Sangam Fast Food`
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Resend email failed');
      }

      console.log('Payment email sent successfully');
      return true;

    } catch (e) {
      console.error('Payment email failed:', e.message);
      return false;
    }
  }

  async function sendCode(o, paid) {
    const code = six();
    o.payHash = hash(o._id, code);
    o.payTries = 0;

    return mail(
      o,
      paid ? 'Payment successful' : 'Payment verification code',
      paid
        ? `Your payment of Rs ${o.total} is successful.
Payment number: ${o.payNo}
Your confirmation code: ${code}
Enter it in the app.`
        : `Your code to proceed to payment is ${code}.`
    );
  }

  function push(o, status) {
    o.events.push({ status, at: new Date() });
  }

  async function giveBack(o) {
    for (const r of o.stockPlan || []) {
      await M('Ingredient').findByIdAndUpdate(r.id, {
        $inc: { stock: r.qty }
      });
    }

    if (o.pointsUsed) {
      await M('User').updateOne(
        { _id: o.customer },
        { $inc: { points: o.pointsUsed } }
      );
    }
  }

  async function cancel(o, why) {
    o.status = 'Cancelled';
    o.stage = '';
    o.stageEnds = null;
    o.comment = why;
    o.refundDue = !!o.paid;
    push(o, 'Cancelled');

    await o.save();
    await giveBack(o);
    await syncPayment(o);
  }

  function cook(o) {
    o.status = 'Preparing';
    o.stage = '';
    o.stageEnds = null;
    o.deadline = new Date(Date.now() + 15 * 60000);
    push(o, 'Preparing');
  }

  const busy = new Set();

  setInterval(async () => {
    try {
      for (const x of await M('Order')
        .find({ status: 'Accepted', stageEnds: { $lt: new Date() } })
        .select('_id')
        .lean()) {

        const id = String(x._id);

        if (busy.has(id)) continue;

        const o = await M('Order').findById(id);

        if (!o || o.status !== 'Accepted' || !o.stageEnds || o.stageEnds > new Date()) {
          continue;
        }

        if (o.stage === 'paycode') {
          cook(o);
          await o.save();
        } else {
          await cancel(o, 'Time over: payment was not completed');
        }
      }
    } catch (e) {
      console.error(e.message);
    }
  }, 3000).unref();

  // Owner accepts an order
  app.post('/api/action', async (req, res, next) => {
    try {
      if (
        req.user.role !== 'owner' ||
        req.body.action !== 'accept' ||
        !mongoose.isValidObjectId(req.body.id)
      ) {
        return next();
      }

      const o = await M('Order').findById(req.body.id);

      if (!o || o.status !== 'Placed' || o.method) return next();

      o.status = 'Accepted';
      setStage(o, 'choose');
      push(o, 'Accepted');

      await o.save();

      mail(
        o,
        'Your order is accepted',
        'Your order is accepted. Open the app now to pay or cancel. You have 1 minute.'
      );

      res.json(pubOrder(o, req.user));
    } catch (e) {
      next(e);
    }
  });

  const find = async req =>
    mongoose.isValidObjectId(req.body.id)
      ? M('Order').findOne({
        _id: req.body.id,
        ...(req.user.role === 'owner' ? {} : { customer: req.user.id })
      })
      : null;

  app.post('/api/flow', async (req, res, next) => {
    let id;

    try {
      const o = await find(req);
      const { step, code } = req.body;
      const who = req.user.role;

      if (!o || !['owner', 'customer'].includes(who)) {
        return fail(res, 'Order missing');
      }

      if (who === 'owner' && step === 'refunded' && o.refundDue) {
        o.refundDue = false;
        push(o, 'Refunded');
        await o.save();

        mail(o, 'Refund sent', `Rs ${o.total} has been refunded.`);
        return res.json({ ok: true });
      }

      if (o.status !== 'Accepted') {
        return fail(res, 'This order is no longer waiting for payment');
      }

      if (o.stageEnds && o.stageEnds < new Date() && o.stage !== 'paycode') {
        return fail(res, 'Time is over for this order');
      }

      id = String(o._id);
      busy.add(id);

      if (who === 'owner') {
        if (step === 'received' && o.stage === 'claimed') {
          o.paid = true;
          o.paymentStatus = 'Paid';
          o.paidAt = new Date();
          o.payNo = 'PAY-' + crypto.randomBytes(4).toString('hex').toUpperCase();
          o.paymentRef = o.payNo;

          push(o, 'Payment received');

          // If the email cannot be sent, do not block a paid order on a code.
          if (await sendCode(o, true)) {
            setStage(o, 'paycode');
          } else {
            cook(o);
          }

        } else if (step === 'notreceived' && o.stage === 'claimed') {
          await cancel(
            o,
            'Hotel did not receive the payment. If money was deducted, call the hotel.'
          );
          return res.json({ ok: true });

        } else {
          return fail(res, 'Not allowed now');
        }

      } else if (step === 'cancel' && ['choose', 'code', 'scan'].includes(o.stage)) {
        await cancel(o, 'Cancelled by customer');
        return res.json({ ok: true });

      } else if (step === 'cod' && o.stage === 'choose') {
        o.method = 'COD';
        cook(o);

      } else if (
        (step === 'proceed' && o.stage === 'choose') ||
        (step === 'resend' && ['code', 'paycode'].includes(o.stage))
      ) {
        if (step === 'resend' && (o.payResends || 0) >= 3) {
          return fail(res, 'No more resends. Please call the hotel.');
        }

        if (!await sendCode(o, o.stage === 'paycode')) {
          return fail(res, 'Could not send the e-mail. Try again.');
        }

        if (step === 'proceed') {
          o.method = 'UPI';
          setStage(o, 'code');
        } else {
          o.payResends = (o.payResends || 0) + 1;
        }

      } else if (step === 'code' && ['code', 'paycode'].includes(o.stage)) {
        o.payTries = (o.payTries || 0) + 1;

        if (hash(o._id, String(code || '').trim()) !== o.payHash) {
          if (o.payTries >= TRIES) {
            await cancel(o, 'Wrong code 3 times');
            return res.json({ ok: true });
          }

          await o.save();
          return fail(res, `Wrong code. ${TRIES - o.payTries} left.`);
        }

        o.payHash = '';

        if (o.stage === 'code') {
          setStage(o, 'scan');
        } else {
          push(o, 'Payment verified');
          cook(o);
        }

      } else if (step === 'claim' && o.stage === 'scan') {
        setStage(o, 'claimed');
        push(o, 'Customer says paid');

      } else {
        return fail(res, 'Not allowed now');
      }

      await o.save();
      await syncPayment(o);
      res.json({ ok: true });

    } catch (e) {
      next(e);
    } finally {
      if (id) busy.delete(id);
    }
  });
};
