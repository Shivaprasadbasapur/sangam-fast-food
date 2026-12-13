// Application store: all shared state and every call to the server.
// Components read it with useStore() and re-render when it changes.
import { useSyncExternalStore } from 'react';

let token = sessionStorage.getItem('token');
let snapshot = {
  data: null,               // last /api/state answer
  fetchedAt: 0,
  view: token ? { name: 'blank' } : { name: 'landing' },
  tab: '',
  cart: [],
  category: 'All', diet: 'All', searchText: '', fullMenu: false,
  histFilter: 'All', histQuery: '',
  month: new Date(),
  oui: {},                  // per-order screen state (open panels, drafts)
  toast: null,
  popup: null,
  dialogItem: null,
  navEpoch: 0,              // changes on every navigation: screens start fresh
  formEpoch: 0              // changes after a save: forms are cleared
};
const listeners = new Set();
const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const get = () => snapshot;
export function set(patch) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach(fn => fn());
}
export const useStore = () => useSyncExternalStore(subscribe, get);
export const roleOf = s => s.data?.user.role;

// ---- per-order screen state ----
export const ost = id => snapshot.oui[id] || {};
export const setOst = (id, patch) => set({ oui: { ...snapshot.oui, [id]: { ...ost(id), ...patch } } });

// ---- helpers ----
let toastTimer;
export function toast(text) {
  set({ toast: { text, visible: true } });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => set({ toast: { text, visible: false } }), 4000);
}

export async function api(path, body, method = 'POST') {
  const r = await fetch('/api/' + path, {
    method: body === undefined ? 'GET' : method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error);
  return d;
}

// One action at a time, so a double click never sends a request twice.
let busy = false;
export async function run(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); } catch (e) { toast(e.message); } finally { busy = false; }
}

// ---- loading data ----
let last = '', savedLoaded = '', codeSeen = null, codeSeenUser = '';

export async function refresh(force = false) {
  if (!token) return;
  const asked = token;
  const data = await api('state');
  if (token !== asked) return;
  const signature = JSON.stringify(data);
  if (last && signature !== last && !force) toast('Restaurant or order information updated');
  const role = data.user.role;
  const patch = {};
  if (!snapshot.tab) patch.tab = role === 'customer' ? 'Menu' : role === 'owner' ? 'Live Orders' : 'Available Orders';
  if (role === 'customer' && savedLoaded !== data.user.id) { savedLoaded = data.user.id; patch.cart = data.user.cart || []; }
  if (force || signature !== last) {
    last = signature;
    patch.data = data;
    patch.fetchedAt = Date.now();
    if (force) patch.formEpoch = snapshot.formEpoch + 1;
  }
  if (Object.keys(patch).length) set(patch);
  watchDeliveryCodes(data);
}

// Pop-up for the delivery boy as soon as the customer's code is accepted.
function watchDeliveryCodes(data) {
  if (data.user.role !== 'delivery') { codeSeen = null; return; }
  if (codeSeenUser !== data.user.id) { codeSeen = null; codeSeenUser = data.user.id; }
  const cur = {};
  for (const o of data.orders) if (o.codeInfo) cur[o._id] = !!o.codeInfo.verified;
  if (codeSeen) for (const id in cur) if (cur[id] && codeSeen[id] === false) {
    const o = data.orders.find(x => x._id === id);
    set({ popup: { title: 'Valid code', msg: `${o?.customerName || 'The customer'} entered the correct delivery code. You can now confirm the delivery.` } });
  }
  codeSeen = cur;
}

export function start() {
  sessionStorage.removeItem('payOrder');
  if (token) refresh(true).catch(logout);
  return setInterval(() => { if (token && !busy) refresh().catch(() => {}); }, 4000);
}

// ---- navigation and sign-in ----
export function go(tab) {
  const patch = { tab, navEpoch: snapshot.navEpoch + 1 };
  if (['Menu', 'Saved'].includes(tab) && snapshot.tab !== tab) Object.assign(patch, { category: 'All', diet: 'All', searchText: '', fullMenu: false });
  if (tab === 'History' && snapshot.tab !== 'History') Object.assign(patch, { histFilter: 'All', histQuery: '' });
  set(patch);
}

export const showLanding = () => set({ view: { name: 'landing' } });
export const showLogin = (role, signup = false) => set({ view: { name: 'login', role, signup } });

export function auth(form, role, signup) {
  run(async () => {
    const d = await api('auth', { ...Object.fromEntries(new FormData(form)), role, signup });
    token = d.token;
    sessionStorage.setItem('token', token);
    set({ cart: [], tab: '' });
    await refresh(true);
  });
}

export function logout() {
  savedLoaded = '';
  last = '';
  token = null;
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('payOrder');
  set({ data: null, cart: [], view: { name: 'landing' }, dialogItem: null });
}

// ---- cart and favourites ----
let prefQueue = Promise.resolve();
function persist(body) {
  prefQueue = prefQueue.catch(() => {}).then(() => api('preferences', body)).catch(e => toast(e.message));
  return prefQueue;
}
export function setCart(cart) {
  set({ cart });
  if (roleOf(snapshot) === 'customer') persist({ cart });
}

export function changeQty(n, delta) {
  const cart = snapshot.cart.map(c => ({ ...c }));
  if (cart[n].qty + delta > 100) { toast('Maximum 100 quantity allowed per item and portion.'); return; }
  cart[n].qty += delta;
  if (cart[n].qty <= 0) cart.splice(n, 1);
  setCart(cart);
}

export function toggleFavorite(id) {
  const data = snapshot.data;
  const f = new Set(data.user.favorites || []);
  f.has(id) ? f.delete(id) : f.add(id);
  set({ data: { ...data, user: { ...data.user, favorites: [...f] } } });
  persist({ favorites: [...f] });
}

function setAddresses(addresses) {
  const data = snapshot.data;
  set({ data: { ...data, user: { ...data.user, addresses } } });
  persist({ addresses });
}
export function addAddress() {
  const a = prompt('Enter full address');
  if (a?.trim()) setAddresses([...(snapshot.data.user.addresses || []), a.trim()]);
}
export const removeAddress = n => setAddresses(snapshot.data.user.addresses.filter((_, i) => i !== n));

export function reorder(id) {
  const o = snapshot.data.orders.find(x => x._id === id);
  const cart = o.items.filter(i => snapshot.data.menu.some(m => m._id === i.id && m.available))
    .map(i => ({ id: i.id, portion: i.portion, qty: Math.min(100, i.qty) }));
  set({ cart });
  go('Cart');
  toast('Available items added to cart');
  setCart(cart);
}

let requestKey = '';
export function placeOrder(f) {
  run(async () => {
    requestKey = requestKey || crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    await prefQueue;
    await api('order', {
      cart: snapshot.cart, address: f.address.value, phone: f.phone.value, priority: f.priority.checked, reward: f.reward.checked,
      deliveryType: f.deliveryType.value, instructions: f.instructions.value, coupon: f.coupon.value, requestKey
    });
    requestKey = '';
    set({ cart: [], tab: 'Track Order' });
    await refresh(true);
    toast('Order created. Choose how to pay.');
  });
}

export function saveProfile(form) {
  run(async () => {
    const d = Object.fromEntries(new FormData(form));
    await api('profile', d, 'PATCH');
    if (d.newPassword) { logout(); toast('Password changed. Sign in again.'); return; }
    await refresh(true);
    toast('Profile saved');
  });
}

// ---- order actions ----
export function action(id, name, extra = {}) {
  run(async () => { await api('action', { id, action: name, ...extra }); await refresh(true); toast('Order updated'); });
}
export const flow = (id, step, code) => run(async () => {
  try { await api('flow', { id, step, code }); } finally { await refresh(true); }
});
export function cancelUnpaid(id) {
  if (!confirm('Cancel this unpaid order? Its items will replace your current cart.')) return;
  run(async () => { await api('action', { id, action: 'cancelunpaid' }); await refresh(true); reorder(id); });
}
export function rejectOrder(id) {
  const comment = prompt('Reason for rejecting order');
  if (comment) action(id, 'reject', { comment });
}
export function cancelOrder(id) {
  const comment = prompt('Reason for cancellation');
  if (comment) action(id, 'cancelrequest', { comment });
}
export function assignPartner(id) {
  const p = snapshot.data.partners.filter(x => x.active !== false);
  const n = Number(prompt(p.map((x, i) => `${i + 1}. ${x.name}`).join('\n') + '\nSelect number'));
  if (p[n - 1]) action(id, 'manual', { partner: p[n - 1]._id });
}

// ---- hotel open / closed (owner) ----
const shopCall = (body, msg) => run(async () => { await api('shop', body); await refresh(true); toast(msg); });
export function setShopMode(m) {
  if ((snapshot.data.hours?.mode || 'auto') !== m) shopCall({ mode: m }, m === 'auto' ? 'Automatic mode on' : 'Manual mode on');
}
export const setShopOpen = v => shopCall({ open: v }, v ? 'Hotel is open' : 'Hotel is closed');
export const extendHotel = min => shopCall({ extendMinutes: min }, 'Closing time extended');
export const clearExtension = () => shopCall({ clearExtension: true }, 'Extension removed');

// ---- menu management (owner) ----
export function updateItem(id, d) {
  run(async () => { await api('menu', { id, ...d }); await refresh(true); });
}
export function editItem(id) {
  const i = snapshot.data.menu.find(x => x._id === id), name = prompt('Name', i.name);
  if (!name) return;
  const full = Number(prompt('Full price', i.full)), half = Number(prompt('Half price (0 if none)', i.half || 0));
  if (full > 0 && half >= 0) updateItem(id, { name, full, half: half || null });
}
export function editRecipe(id) {
  const i = snapshot.data.menu.find(x => x._id === id), list = snapshot.data.ingredients || [];
  if (!list.length) return toast('Add ingredients in Management first');
  const rows = [];
  for (const g of list) {
    const old = i.recipe?.find(r => r.id === g._id);
    const half = prompt(`${g.name} (${g.unit}) per half`, old?.half || 0);
    if (half === null) return;
    const full = prompt(`${g.name} (${g.unit}) per full`, old?.full || 0);
    if (full === null) return;
    const h = Number(half), f = Number(full);
    if (!Number.isFinite(h) || !Number.isFinite(f) || h < 0 || f < 0) return toast('Invalid quantity');
    if (h || f) rows.push({ id: g._id, half: h, full: f });
  }
  updateItem(id, { recipe: rows });
}

// ---- restaurant management (owner) ----
export function managementCall(path, d) {
  run(async () => { await api(path, d); await refresh(true); toast('Saved'); });
}
