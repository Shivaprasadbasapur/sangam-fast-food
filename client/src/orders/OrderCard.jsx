import { useStore, roleOf, setOst } from '../store.js';
import { money, date, oid, FINISHED } from '../lib/format.js';
import Icon from '../components/Icon.jsx';
import CodeBox from './CodeBox.jsx';
import OrderDetails from './OrderDetails.jsx';
import { controlsFor } from './controls.jsx';
import useNow from './useNow.js';

const pillClass = s => (s === 'Delivered' ? 'st-done' : s === 'Rejected' ? 'st-bad' : s === 'Cancelled' ? 'st-off' : s === 'Awaiting payment' ? 'st-wait' : 'st-live');

// Kitchen countdown shown while the food is being prepared.
function useCountdown(deadline) {
  const now = useNow();
  if (!deadline) return null;
  const n = Math.max(0, Math.ceil((new Date(deadline) - now) / 1000));
  return {
    text: `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')} remaining`,
    level: n < 120 ? 'urgent' : n < 600 ? 'warning' : ''
  };
}

export default function OrderCard({ order: o }) {
  const s = useStore(), role = roleOf(s), id = o._id;
  const full = !!o.items;
  const saved = s.oui[id]?.open;
  const open = full && (saved !== undefined ? saved : !FINISHED.includes(o.status));
  const count = useCountdown(o.status === 'Preparing' ? o.deadline : null);
  const n = full ? o.items.reduce((a, i) => a + i.qty, 0) : 0;
  const title = role === 'customer' || !full
    ? (full ? o.items[0].name + (o.items.length > 1 ? ` +${o.items.length - 1} more` : '') : 'Order ' + oid(o))
    : o.customerName || 'Customer';
  const avatar = role === 'customer' || !full ? <Icon name={full ? 'tools-kitchen-2' : 'motorbike'} /> : (o.customerName || '?')[0].toUpperCase();
  const controls = controlsFor(o, role, open);
  const code = role === 'customer' && o.status === 'Reached location' && o.codeInfo ? <CodeBox order={o} role={role} /> : null;

  return (
    <article className={['oc-card', open && 'open', count?.level].filter(Boolean).join(' ')} id={`oc-${id}`} data-deadline={count ? o.deadline : undefined}>
      <button className={`oc-hd ${full ? '' : 'static'}`} onClick={full ? () => setOst(id, { open: !open }) : undefined}
        aria-expanded={full ? open : undefined} tabIndex={full ? undefined : -1}>
        <span className="av">{avatar}</span>
        <span className="mid">
          <p className="nm">{title} <span className={`pill ${pillClass(o.status)}`}>{o.status}</span>{o.priority && <span className="prio">PRIORITY</span>}</p>
          <p className="sub">{oid(o)} · {date(o.createdAt)}</p>
        </span>
        <span>
          <p className="pr">{money(o.total)}</p>
          {full && <p className="sub" style={{ textAlign: 'right' }}>{n} item{n === 1 ? '' : 's'}</p>}
        </span>
        {full && <Icon name="chevron-down" className="chev" />}
      </button>
      {(count || controls.length > 0 || code) && (
        <div className="oc-vis">
          {count && <p className="timer">{count.text}</p>}
          {code}
          {o.cancelRequest && !o.cancelDecision && role === 'owner' && <div className="note n-grey">Cancellation requested: {o.cancelRequest}</div>}
          {controls.length > 0 && <div className="row">{controls}</div>}
        </div>
      )}
      {full && <div className="oc-dt"><OrderDetails order={o} role={role} open={open} /></div>}
    </article>
  );
}
