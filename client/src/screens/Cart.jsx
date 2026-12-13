import { useState } from 'react';
import { useStore, changeQty, setCart, placeOrder } from '../store.js';
import { money, cartTotal } from '../lib/format.js';

// Live bill preview, same rules as the server (the coupon stacks on the automatic discounts).
function Bill({ data, total, code, reward, priority, deliveryType }) {
  const delivered = data.orders.filter(o => o.status === 'Delivered').length;
  let d = Math.max(delivered === 0 ? Math.min(50, Math.floor(total * 0.1)) : 0, Math.floor(total * (total > 999 ? 0.1 : total > 499 ? 0.05 : 0)));
  let note = '';
  const c = code.trim().toUpperCase();
  if (c) {
    const offer = (data.offers || []).find(x => x.code === c);
    if (!offer) note = '❌ Invalid or inactive coupon';
    else if (total < offer.min) note = `Add ₹${offer.min - total} more to use ${c}`;
    else {
      const off = Math.min(Math.max(0, total - d), offer.value);
      d += off;
      note = `✅ ${c} applied: −${money(off)}`;
    }
  }
  if (reward) d += Math.min(Math.floor(data.user.points / 100) * 100, Math.floor(Math.max(0, total - d) / 10) * 100) / 10;
  const fee = deliveryType === 'pickup' ? 0 : data.deliveryCharge || 0;
  return (
    <p id="bill">
      {`Subtotal ${money(total)} · Discount ${money(d)} · Delivery ${fee ? money(fee) : 'Free'} · Total ${money(total - d + (priority ? 30 : 0) + fee)}`}
      {note && <><br /><small>{note}</small></>}
    </p>
  );
}

export default function Cart() {
  const { data, cart } = useStore();
  const [deliveryType, setDeliveryType] = useState('delivery');
  const [priority, setPriority] = useState(false);
  const [reward, setReward] = useState(false);
  const [coupon, setCoupon] = useState('');
  const total = cartTotal(cart, data.menu);
  const user = data.user, pickup = deliveryType === 'pickup';

  return (
    <>
      <h2>Your cart</h2>
      {cart.length ? cart.map((c, n) => {
        const item = data.menu.find(x => x._id === c.id), price = item?.[c.portion] || 0;
        return (
          <div className="card row" key={c.id + c.portion}>
            <strong>{item?.name || 'Removed item'} · {c.portion}</strong>
            {` ${money(price)} × ${c.qty} ${!item?.available ? 'Unavailable' : ''} `}
            <button className="" onClick={() => changeQty(n, -1)}>−</button>
            <button className="" onClick={() => changeQty(n, 1)}>+</button>
            <button className="danger" onClick={() => setCart(cart.filter((_, i) => i !== n))}>Remove</button>
          </div>
        );
      }) : <p>Your cart is empty.</p>}
      <form className="card" data-total={total} onSubmit={e => { e.preventDefault(); placeOrder(e.target); }}>
        <h3>Checkout</h3>
        <label>Receiving method
          <select name="deliveryType" value={deliveryType} onChange={e => setDeliveryType(e.target.value)}>
            <option value="delivery">Home delivery</option>
            <option value="pickup">Self pickup</option>
          </select>
        </label>
        {!!user.addresses?.length && (
          <label>Saved addresses
            <select onChange={e => { e.target.form.address.value = e.target.value; }}>
              <option value="">Select address</option>
              {user.addresses.map((a, i) => <option key={i}>{a}</option>)}
            </select>
          </label>
        )}
        <label hidden={pickup}>Delivery address<textarea name="address" required={!pickup} defaultValue={user.address || ''} /></label>
        <label>Phone<input name="phone" pattern="[0-9]{10}" required defaultValue={user.phone || ''} /></label>
        <label><input type="checkbox" name="priority" checked={priority} onChange={e => setPriority(e.target.checked)} /> Priority order +₹30</label>
        <label><input type="checkbox" name="reward" checked={reward} onChange={e => setReward(e.target.checked)} /> Redeem points ({user.points})</label>
        <label>Coupon code<input name="coupon" placeholder="Enter coupon code" autoComplete="off" value={coupon} onChange={e => setCoupon(e.target.value)} /></label>
        <label>Special / delivery instructions<textarea name="instructions" maxLength="300" /></label>
        <Bill data={data} total={total} code={coupon} reward={reward} priority={priority} deliveryType={deliveryType} />
        <button disabled={!cart.length || !data.shop.open || !!data.shop.maintenance}>Place order</button>
        <small>You will choose a payment method on the next page.</small>
      </form>
    </>
  );
}
