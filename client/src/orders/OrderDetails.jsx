// Expanded part of an order card: journey, items, bill, customer, delivery boy, history, rating and reward.
import { useState } from 'react';
import { api, run, refresh, toast, action, ost, setOst } from '../store.js';
import { money, date, otime, FINISHED } from '../lib/format.js';
import Icon from '../components/Icon.jsx';
import { toggleForm } from './controls.jsx';

const evAt = (o, name) => (o.events || []).find(e => e.status === name)?.at;

function stageList(o) {
  const pick = o.deliveryType === 'pickup';
  const stages = [['Placed', ['Placed']], ['Preparing', ['Preparing']], ['Ready', ['Ready']]];
  if (!pick) stages.push(['On the way', ['Out for delivery', 'Picked up']]);
  stages.push([pick ? 'Collected' : 'Delivered', ['Delivered']]);
  return stages.map(([label, keys]) => {
    let at = null, name = label;
    for (const k of keys) { at = evAt(o, k); if (at) { name = k === 'Delivered' ? label : k; break; } }
    return { label, at, name };
  });
}

function Journey({ o }) {
  const [picked, setPicked] = useState(null);
  if (['Rejected', 'Cancelled'].includes(o.status) || !o.events) return null;
  const st = stageList(o), last = st.reduce((a, s, i) => (s.at ? i : a), -1);
  const selected = picked ?? last;
  const caption = s => (s.at ? `${s.name} · ${otime(s.at)}` : `${s.label} · not yet`);
  const cap = picked !== null ? caption(st[picked]) : last >= 0 ? `${st[last].name} · ${otime(st[last].at)}` : 'Waiting for payment';
  return (
    <div className="sec">
      <p className="lb">Order journey</p>
      <div className="steps">
        {st.map((s, i) => (
          <div key={s.label} className={`step ${s.at ? 'done' : 'todo'} ${s.at && st[i + 1]?.at ? 'link' : ''} ${i === selected ? 'sel' : ''}`}
            data-cap={caption(s)} onClick={() => setPicked(i)}>
            <span className="dot">{s.at ? <Icon name="check" /> : null}</span>
            <span className="l">{s.label}</span>
          </div>
        ))}
      </div>
      <div className="cap">{cap}</div>
    </div>
  );
}

function BillBlock({ o }) {
  const row = (label, value, cls = '') => <div className={cls}><span>{label}</span><span>{value}</span></div>;
  return (
    <div className="sec bill">
      <p className="lb">Bill</p>
      {row('Subtotal', money(o.subtotal ?? o.total))}
      {o.discount ? row('Discount' + (o.coupon ? ` (${o.coupon})` : ''), '− ' + money(o.discount)) : null}
      {o.priority ? row('Priority fee', money(30)) : null}
      {o.deliveryType !== 'pickup' ? row('Delivery charges', o.deliveryCharge ? money(o.deliveryCharge) : 'Free') : null}
      {row(`Total · ${o.method || 'Method not selected'} · ${o.paid ? 'Paid' : 'Pending'}`, money(o.total), 'tot')}
    </div>
  );
}

function TileBody({ icon, bg, fg, label, children }) {
  return (
    <>
      <span className="tic" style={{ background: bg, color: fg }}><Icon name={icon} /></span>
      <div><p className="t1">{label}</p><p className="t2">{children}</p></div>
    </>
  );
}
const Tile = props => <div className="tile"><TileBody {...props} /></div>;

function DeliveryTile({ o, role }) {
  const purple = { icon: 'truck-delivery', bg: '#f3e1f5', fg: '#7a2d86', label: 'Order type' };
  if (o.deliveryType === 'pickup') return <Tile {...purple}>Pickup</Tile>;
  if (o.partner && role !== 'delivery') {
    const shown = !!ost(o._id).dboy;
    return (
      <button className={`tile ${shown ? 'open' : ''}`} onClick={() => setOst(o._id, { dboy: !shown })}>
        <span className="tic" style={{ background: purple.bg, color: purple.fg }}><Icon name="truck-delivery" /></span>
        <div><p className="t1">Order type</p><p className="t2">Delivery</p><p className="tap">Tap for delivery boy</p></div>
        <Icon name="chevron-down" className="chev" />
      </button>
    );
  }
  return <Tile {...purple}>Delivery{role !== 'delivery' && <> <span className="sub">· partner not assigned yet</span></>}</Tile>;
}

function DeliveryBoyPanel({ o, role }) {
  if (!o.partner || role === 'delivery' || o.deliveryType === 'pickup') return null;
  const p = o.partnerInfo || { name: o.partnerName || 'Delivery partner' };
  const a = evAt(o, 'Assigned'), d = evAt(o, 'Delivered');
  let took = '—';
  if (a && d) { const s = Math.max(0, Math.round((new Date(d) - new Date(a)) / 1000)); took = s < 120 ? `${s} sec` : `${Math.round(s / 60)} min`; }
  const cash = o.method === 'COD' ? (o.paid ? money(o.total) : 'Not yet') : (o.paid ? 'Paid online' : '—');
  const steps = ['Assigned', 'Picked up', 'Out for delivery', 'Reached location', 'Delivered'].map(n => [n, evAt(o, n)]).filter(x => x[1]);
  const stat = (label, value) => <div className="dst"><p className="t1">{label}</p><p className="t2">{value}</p></div>;
  return (
    <div className={`panel ${ost(o._id).dboy ? 'open' : ''}`} id={`db-${o._id}`}>
      <div className="dboy">
        <div className="dh">
          <div className="av">{(p.name || 'D')[0].toUpperCase()}</div>
          <div><p className="nm">{p.name || 'Delivery partner'}</p><p className="sub">Delivery boy</p></div>
          {p.phone && <a className="call" href={`tel:${p.phone}`} aria-label="Call delivery boy"><Icon name="phone" /></a>}
        </div>
        <div className="dstats">
          {stat('Phone', p.phone || (role === 'customer' && FINISHED.includes(o.status) ? 'Hidden after delivery' : 'Not added'))}
          {stat('Vehicle no.', p.vehicle || 'Not added')}
          {stat('Delivery time', took)}
          {stat('Cash collected', cash)}
        </div>
        {steps.length > 0 && <div className="dl">{steps.map(([n, t]) => <div key={n}><span>{n}</span><b>{otime(t)}</b></div>)}</div>}
      </div>
    </div>
  );
}

function HistoryDropdown({ o }) {
  const ev = o.events || [];
  if (!ev.length) return null;
  const shown = !!ost(o._id).hist;
  return (
    <div className="sec">
      <button className={`dd ${shown ? 'open' : ''}`} onClick={() => setOst(o._id, { hist: !shown })}>
        <span className="tic"><Icon name="timeline-event" /></span>
        <span className="tx"><b>Track order history</b><span>{ev.length} updates · {ev[0].status} to {ev[ev.length - 1].status}</span></span>
        <Icon name="chevron-down" className="chev" />
      </button>
      <div className={`panel ${shown ? 'open' : ''}`} id={`hs-${o._id}`}>
        <div className="tl">{ev.map((e, i) => <div className="tli" key={i}><span>✓ {e.status}</span><em>{date(e.at)}</em></div>)}</div>
      </div>
    </div>
  );
}

function Stars({ value, readOnly, onPick }) {
  return [1, 2, 3, 4, 5].map(i => (
    <button type="button" key={i} className={`star ${i <= value ? 'on' : ''} ${readOnly ? 'ro' : ''}`}
      {...(readOnly ? { tabIndex: -1, 'aria-hidden': true } : { 'aria-label': `${i} star`, 'data-n': i, onClick: () => onPick(i) })}>
      <Icon name="star" />
    </button>
  ));
}

function Feedback({ o, role, open }) {
  const id = o._id, s = ost(id);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const send = work => { setPending(true); Promise.resolve(run(work)).finally(() => setPending(false)); };

  if (o.rating) {
    const sendReply = () => {
      const v = (ost(id).replyText ?? o.response ?? '').trim();
      if (!v) { setError(true); return; }
      send(async () => { await api('action', { id, action: 'reply', comment: v }); setOst(id, { replyText: undefined, reply: false }); await refresh(true); toast('Reply sent'); });
    };
    return (
      <div className="sec">
        <p className="lb">{role === 'customer' ? 'Your rating' : 'Customer feedback'}</p>
        <div className="fb">
          <div className="stars"><Stars value={o.rating} readOnly /></div>
          {o.comment && <p style={{ marginTop: 4 }}>{o.comment}</p>}
        </div>
        {o.response && <div className="rep"><b>{role === 'owner' ? 'Your reply' : 'Owner reply'}:</b> {o.response}</div>}
        {role === 'owner' && (
          <>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="orange" onClick={() => toggleForm(id, 'reply', open)}><Icon name="message-reply" /> {o.response ? 'Edit reply' : 'Reply to feedback'}</button>
            </div>
            <div className="form" id={`rpf-${id}`} hidden={!s.reply}>
              <textarea maxLength="500" placeholder="Write your reply to the customer" value={s.replyText ?? o.response ?? ''} onChange={e => setOst(id, { replyText: e.target.value })} />
              <p className="err" hidden={!error}>Write a reply first</p>
              <button className="orange" disabled={pending} onClick={sendReply}>Send reply</button>
            </div>
          </>
        )}
      </div>
    );
  }
  if (role !== 'customer' || o.status !== 'Delivered') return null;
  const submit = () => {
    const { stars, text } = ost(id);
    if (!stars) { setError(true); return; }
    send(async () => {
      await api('action', { id, action: 'feedback', rating: stars, comment: (text || '').trim() });
      setOst(id, { stars: undefined, text: undefined, rate: false });
      await refresh(true);
      toast('Thanks for your rating');
    });
  };
  return (
    <div className="form" id={`rf-${id}`} hidden={!s.rate} style={{ marginTop: 16 }}>
      <p className="lb">How was your order?</p>
      <div className="stars" data-id={id}><Stars value={s.stars || 0} onPick={n => { setOst(id, { stars: n }); setError(false); }} /></div>
      <textarea maxLength="500" placeholder="Write your feedback (optional)" value={s.text || ''} onChange={e => setOst(id, { text: e.target.value })} />
      <p className="err" hidden={!error}>Choose a star rating first</p>
      <button className="orange" disabled={pending} onClick={submit}>Submit rating</button>
    </div>
  );
}

function ScratchReward({ o, role }) {
  if (role !== 'customer' || o.status !== 'Delivered') return null;
  const claimed = !!o.scratchClaimed;
  return (
    <div className="sec scratch">
      <div className="win">
        <span className="tic"><Icon name="gift" /></span>
        <div><p className="t1">Scratch reward</p><p className="big">{claimed ? (o.scratchPoints ? `You won ${o.scratchPoints} points` : 'Reward claimed') : 'Scratch to win points!'}</p></div>
      </div>
      {!claimed && <button className="cover" onClick={() => action(o._id, 'scratch')}><Icon name="sparkles" /> Reveal scratch reward</button>}
    </div>
  );
}

export default function OrderDetails({ order: o, role, open }) {
  return (
    <div className="oc-in">
      {o.status === 'Rejected' && <div className="sec"><div className="note n-red"><b>Rejected:</b> {o.comment || 'No reason given'}</div></div>}
      {o.cancelRequest && !o.cancelDecision && <div className="sec"><div className="note n-grey"><b>Cancellation requested:</b> {o.cancelRequest}</div></div>}
      {o.cancelDecision && <div className="sec"><div className="note n-grey"><b>Cancellation {o.cancelDecision}.</b>{o.cancelRequest ? ' ' + o.cancelRequest : ''}</div></div>}
      {o.instructions && <div className="sec"><div className="note"><Icon name="notes" /> <b>Instructions:</b> {o.instructions}</div></div>}
      <Journey o={o} />
      <div className="sec">
        <p className="lb">Order details</p>
        {o.items.map((i, n) => (
          <div className="li" key={n}><span>{i.name}<small>{i.portion}</small><small>× {i.qty}</small></span><b>{money(i.price * i.qty)}</b></div>
        ))}
      </div>
      <BillBlock o={o} />
      <div className="sec info">
        <div className="cust">
          <div className="av">{(o.customerName || '?')[0].toUpperCase()}</div>
          <div><p className="nm">{o.customerName || ''}</p><p className="sub">{role === 'customer' ? 'You' : 'Customer'}</p></div>
        </div>
        <div className="grid2">
          <Tile icon="phone" bg="#dff3e8" fg="#0f5a3b" label="Phone">{o.phone || ''}</Tile>
          <Tile icon="map-pin" bg="#fbe7cf" fg="#a64b16" label="Address">{o.deliveryType === 'pickup' ? 'Self pickup' : o.address || ''}</Tile>
          <Tile icon="cash" bg="#fff1c9" fg="#8a6410" label="Payment">
            {o.method || 'Not selected'} <span className={`paid ${o.paid ? '' : 'pend'}`}>{o.paid ? <><Icon name="check" />Paid</> : 'Pending'}</span>
          </Tile>
          <DeliveryTile o={o} role={role} />
        </div>
        <DeliveryBoyPanel o={o} role={role} />
      </div>
      <HistoryDropdown o={o} />
      <Feedback o={o} role={role} open={open} />
      <ScratchReward o={o} role={role} />
    </div>
  );
}
