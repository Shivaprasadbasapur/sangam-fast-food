import { useStore, managementCall } from '../store.js';
import { money, date } from '../lib/format.js';

function submit(e, path) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  for (const k of ['stock', 'value', 'min']) if (k in d) d[k] = Number(d[k]);
  if (path === 'coupon') d.active = true;
  managementCall(path, d);
}

function stockEdit(g) {
  const n = prompt('New stock', g.stock);
  if (n !== null) managementCall('ingredient', { id: g._id, name: g.name, unit: g.unit, stock: Number(n) });
}

export default function Management() {
  const { data, formEpoch } = useStore();
  const revenue = test => money(data.orders.filter(test).reduce((a, o) => a + o.total, 0));
  return (
    <>
      <h2>Restaurant management</h2>
      <div className="grid">
        <section className="card">
          <h3>Maintenance mode</h3>
          <p>{data.shop.maintenance ? 'Enabled' : 'Disabled'}</p>
          <button className="" onClick={() => managementCall('shop', { maintenance: !data.shop.maintenance })}>Toggle maintenance</button>
        </section>
        <section className="card">
          <h3>Sales and payment report</h3>
          <p>Completed revenue: {revenue(o => o.status === 'Delivered' && o.paid)}</p>
          <p>Collected COD: {revenue(o => o.method === 'COD' && o.paid)}</p>
          <p>UPI verified / Card (demo): {revenue(o => ['UPI', 'Card', 'Online test'].includes(o.method) && o.paid)}</p>
        </section>
      </div>

      <section className="card">
        <h3>Ingredient inventory</h3>
        <form className="row" key={formEpoch} onSubmit={e => submit(e, 'ingredient')}>
          <input name="name" placeholder="Ingredient" required />
          <select name="unit"><option>g</option><option>ml</option><option>piece</option></select>
          <input name="stock" type="number" min="0" step="any" required placeholder="Stock" />
          <button>Add ingredient</button>
        </form>
        {data.ingredients.map(g => (
          <p key={g._id}>{g.name} — {g.stock} {g.unit} {g.stock < 10 ? '⚠ Low stock' : ''} <button className="" onClick={() => stockEdit(g)}>Edit stock</button></p>
        ))}
      </section>

      <section className="card">
        <h3>Coupons</h3>
        <form className="row" key={formEpoch} onSubmit={e => submit(e, 'coupon')}>
          <input name="code" required placeholder="Code" />
          <input name="value" type="number" min="1" required placeholder="Discount ₹" />
          <input name="min" type="number" min="0" required placeholder="Minimum order" />
          <button>Save coupon</button>
        </form>
        {data.coupons.map(c => (
          <p key={c._id}>{c.code} — {money(c.value)} {c.active ? 'Active' : 'Inactive'} <button className="" onClick={() => managementCall('coupon', { code: c.code, value: c.value, min: c.min, active: !c.active })}>Toggle</button></p>
        ))}
      </section>

      <section className="card">
        <h3>Delivery partners</h3>
        <form className="row" key={formEpoch} onSubmit={e => submit(e, 'partner')}>
          <input name="name" required placeholder="Name" />
          <input name="email" type="email" required placeholder="Email" />
          <input name="password" type="password" minLength="8" required placeholder="Password" />
          <button>Create account</button>
        </form>
        {data.partners.map(p => (
          <p key={p._id}>{p.name} · {p.email} <button className="" onClick={() => managementCall('partner', { id: p._id, active: p.active === false })}>{p.active === false ? 'Activate' : 'Deactivate'}</button></p>
        ))}
      </section>

      <section className="card">
        <h3>Registered customers</h3>
        {data.customers.map(c => <p key={c._id}>{c.name} · {c.email} · {c.points} points</p>)}
      </section>
      <section className="card">
        <h3>Recent audit events</h3>
        {data.audit.map(a => <p key={a._id}>{date(a.at)} · {a.actor} · {a.action} · {a.detail}</p>)}
      </section>
    </>
  );
}
