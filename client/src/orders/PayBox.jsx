// Payment after the owner accepts: choose -> e-mail code -> scan QR -> owner confirms -> confirmation code.
import { useMemo } from 'react';
import { useStore, flow, ost, setOst } from '../store.js';
import { money, clock } from '../lib/format.js';
import { SHOP_UPI, upiLink, amountQr } from '../lib/upi.js';
import useNow from './useNow.js';

const Box = ({ children }) => <div className="codebox">{children}</div>;
const Step = ({ o, step, cls = '', children }) => <button className={cls} onClick={() => flow(o._id, step)}>{children}</button>;

function TimeLeft({ seconds }) {
  const { fetchedAt } = useStore();
  const now = useNow();
  const end = fetchedAt + seconds * 1000;
  const s = Math.max(0, Math.round((end - now) / 1000));
  return <p className="lb">Time left: <b>{s ? clock(s) : seconds ? 'Checking your payment…' : clock(0)}</b></p>;
}

function CodeInput({ o }) {
  const value = ost(o._id).pay || '';
  return (
    <div className="row">
      <input id={`pc-${o._id}`} inputMode="numeric" maxLength="6" placeholder="6-digit code" value={value} onChange={e => setOst(o._id, { pay: e.target.value })} />
      <button className="orange" onClick={() => { flow(o._id, 'code', value); setOst(o._id, { pay: '' }); }}>Verify</button>
    </div>
  );
}

function Scan({ o }) {
  const qr = useMemo(() => amountQr(o), [o._id, o.total]);
  return (
    <>
      <img src={qr} alt="UPI QR code" width="240" height="240" />
      <p>UPI ID: <b>{SHOP_UPI.id}</b><br />{SHOP_UPI.name}</p>
      <p><a href={upiLink(o)}>Open UPI app on this phone</a></p>
    </>
  );
}

// Returns the element to show for this order and role, or null when there is nothing to show.
export function payBox(o, role) {
  const paidUpi = o.paid && o.method === 'UPI';
  if (role === 'owner') {
    if (o.refundDue) return <Box key="pay"><p className="lb">Refund due: {money(o.total)} ({o.payNo || ''})</p><Step o={o} step="refunded">Refunded</Step></Box>;
    if (o.status !== 'Accepted') return paidUpi ? <div key="pay" className="note n-green">Payment received ✓</div> : null;
    if (o.stage === 'claimed') {
      return (
        <Box key="pay">
          <p className="lb">Customer says {money(o.total)} is paid. Check your UPI app.</p>
          <Step o={o} step="received" cls="orange">Payment received</Step>
          <Step o={o} step="notreceived" cls="danger">Not received</Step>
          <button disabled style={{ opacity: 0.5 }}>Food ready</button>
        </Box>
      );
    }
    return <Box key="pay"><p>Waiting for the customer…</p><button disabled style={{ opacity: 0.5, cursor: 'not-allowed' }}>Food ready</button></Box>;
  }
  if (role !== 'customer') return null;
  if (o.status === 'Cancelled' && o.comment) return <div key="pay" className="note">{o.comment}</div>;
  if (o.status === 'Placed' && !o.method) return <div key="pay" className="note">Waiting for the hotel to accept your order. Do not pay yet.</div>;
  if (o.status !== 'Accepted') return paidUpi ? <div key="pay" className="note n-green">Payment is successful ✓</div> : null;

  const cancel = <Step o={o} step="cancel" cls="danger">Cancel order</Step>;
  if (o.stage === 'choose') {
    return (
      <Box key="pay"><p className="lb">Order accepted!</p><TimeLeft seconds={o.stageLeft} />
        <Step o={o} step="proceed" cls="orange">Proceed to Pay (UPI)</Step><Step o={o} step="cod" cls="alt">Cash on Delivery</Step>{cancel}
      </Box>
    );
  }
  if (o.stage === 'code') {
    return (
      <Box key="pay"><p className="lb">Enter the code we e-mailed you</p><TimeLeft seconds={o.stageLeft} /><CodeInput o={o} />
        <Step o={o} step="resend" cls="alt">Send again</Step>{cancel}
      </Box>
    );
  }
  if (o.stage === 'scan') {
    return (
      <Box key="pay"><p className="lb">Scan and pay {money(o.total)}</p><TimeLeft seconds={o.stageLeft} /><Scan o={o} />
        <Step o={o} step="claim" cls="orange">I have paid</Step>{cancel}
      </Box>
    );
  }
  if (o.stage === 'claimed') return <Box key="pay"><p className="lb">Checking your payment…</p><p>The hotel is confirming it.</p></Box>;
  if (o.stage === 'paycode') {
    return (
      <Box key="pay"><p className="lb">Payment is successful ✓</p><p>Enter the confirmation code from your e-mail.</p><CodeInput o={o} />
        <Step o={o} step="resend" cls="alt">Send again</Step>
      </Box>
    );
  }
  return null;
}
