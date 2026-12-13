import { useStore } from '../store.js';
import { date } from '../lib/format.js';

export default function Notifications() {
  const { data } = useStore();
  const events = data.orders.flatMap(o => (o.events || []).map(e => ({ ...e, id: o._id }))).sort((a, b) => new Date(b.at) - new Date(a.at));
  return (
    <>
      <h2>Notifications</h2>
      {events.length
        ? events.map((e, n) => <article className="card" key={n}>Order #{e.id.slice(-8)} · {e.status}<small>{date(e.at)}</small></article>)
        : <p>No updates yet.</p>}
    </>
  );
}
