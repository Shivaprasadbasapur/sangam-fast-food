import { useState } from 'react';
import { api, run, refresh, toast, ost, setOst } from '../store.js';

// Delivery code: the customer is e-mailed a code, the delivery boy types it in.
export default function CodeBox({ order: o, role }) {
  const [pending, setPending] = useState(false);
  const c = o.codeInfo, id = o._id;
  if (c.verified) return <div className="note n-green">Delivery code verified ✓</div>;

  const verify = () => {
    const code = (ost(id).code || '').trim();
    if (!/^\d{6}$/.test(code)) { toast('Enter the 6-digit code'); return; }
    setPending(true);
    Promise.resolve(run(async () => {
      try { await api('order/verify-code', { id, code }); toast('Code verified'); }
      catch (e) { setOst(id, { code: '' }); throw e; }
      finally { await refresh(true); }
    })).finally(() => setPending(false));
  };
  const resend = () => {
    setPending(true);
    Promise.resolve(run(async () => {
      await api('order/resend-code', { id });
      setOst(id, { code: '' });
      await refresh(true);
      toast('A new code was sent');
    })).finally(() => setPending(false));
  };

  if (role === 'delivery') {
    return (
      <div className="codebox">
        <p className="lb">Ask the customer for the delivery code</p>
        <div className="row">
          <input id={`dc-${id}`} inputMode="numeric" maxLength="6" placeholder="6-digit code" value={ost(id).code || ''} onChange={e => setOst(id, { code: e.target.value })} />
          <button className="orange" disabled={pending} onClick={verify}>Verify</button>
        </div>
        <p className="sub">{c.attemptsLeft} tries left</p>
      </div>
    );
  }
  return (
    <div className="codebox">
      <p className="lb">Your delivery boy has arrived</p>
      <p className="sub">{c.email === 'sent' ? 'Tell him the code from your e-mail when your food is in your hand.' : 'The e-mail could not be sent. Tap Send a new code.'}</p>
      <button className="alt" disabled={pending || !c.resendsLeft} onClick={resend}>Send a new code</button>
    </div>
  );
}
