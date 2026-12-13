import { useStore, set } from '../store.js';
import { money, FINISHED } from '../lib/format.js';
import OrderCard from '../orders/OrderCard.jsx';
import ShopCard from '../orders/ShopCard.jsx';

function HistoryStats({ list, role }) {
  const done = list.filter(o => o.status === 'Delivered');
  const sum = a => a.reduce((t, o) => t + (o.total || 0), 0);
  const third = role === 'owner' ? ['Revenue', money(sum(done.filter(o => o.paid)))]
    : role === 'customer' ? ['Spent', money(sum(done))]
    : ['Cash collected', money(sum(done.filter(o => o.method === 'COD' && o.paid)))];
  return (
    <div className="stats3">
      {[['Orders', list.length], ['Delivered', done.length], third].map(([a, b]) => (
        <div className="sm" key={a}><p className="a">{a}</p><p className="b">{b}</p></div>
      ))}
    </div>
  );
}

function FilterBar({ list, role, filter, query }) {
  return (
    <div className="bar">
      <input id="hist-q" value={query} placeholder={role === 'customer' ? 'Search item or order ID' : 'Search name, phone or order ID'}
        aria-label="Search orders" onChange={e => set({ histQuery: e.target.value })} />
      <span className="bar" style={{ margin: 0 }}>
        {['All', ...FINISHED].map(f => (
          <button key={f} className={`chip ${filter === f ? 'on' : ''}`} data-f={f} onClick={() => set({ histFilter: f })}>
            {f}<b>{f === 'All' ? list.length : list.filter(o => o.status === f).length}</b>
          </button>
        ))}
      </span>
    </div>
  );
}

export default function Orders() {
  const { data, tab, histFilter, histQuery } = useStore();
  const role = data.user.role, history = tab === 'History';
  let list = data.orders.filter(o => history ? FINISHED.includes(o.status)
    : tab === 'Available Orders' ? o.status === 'Ready' && !o.partner && o.deliveryType !== 'pickup'
    : tab === 'Active Delivery' ? o.partner === data.user.id && !FINISHED.includes(o.status)
    : !FINISHED.includes(o.status));
  if (history) list = [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  let shown = list;
  if (history) {
    const q = histQuery.trim().toLowerCase();
    shown = list.filter(o => (histFilter === 'All' || o.status === histFilter)
      && (!q || [o._id.slice(-8), o.customerName, o.phone, ...(o.items || []).map(i => i.name)].join(' ').toLowerCase().includes(q)));
  }

  return (
    <div className="oc">
      <h2 className="oc-h2">{tab}</h2>
      {role === 'owner' && tab === 'Live Orders' && <ShopCard />}
      {history && <><HistoryStats list={list} role={role} /><FilterBar list={list} role={role} filter={histFilter} query={histQuery} /></>}
      <div id="ord-list">
        {shown.length
          ? shown.map(o => <OrderCard key={o._id} order={o} />)
          : <div className="empty">{history ? 'No orders match. Try another filter or search.' : 'No orders here yet.'}</div>}
      </div>
    </div>
  );
}
