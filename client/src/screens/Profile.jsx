import { useStore, saveProfile, addAddress, removeAddress } from '../store.js';
import { money, date } from '../lib/format.js';

export default function Profile() {
  const { data, formEpoch } = useStore();
  const u = data.user, role = u.role;
  return (
    <>
      <form className="card form" key={formEpoch} onSubmit={e => { e.preventDefault(); saveProfile(e.target); }}>
        <h2>My profile</h2>
        <p>{u.email} · {u.role}</p>
        <label>Name<input name="name" required defaultValue={u.name || ''} /></label>
        <label>Phone<input name="phone" defaultValue={u.phone || ''} /></label>
        {role === 'customer' && (
          <>
            <label>Saved address<textarea name="address" defaultValue={u.address || ''} /></label>
            <p>Reward points: {u.points}</p>
          </>
        )}
        {role === 'delivery' && <label>Vehicle number<input name="vehicle" defaultValue={u.vehicle || ''} /></label>}
        <label>Current password<input name="oldPassword" type="password" autoComplete="current-password" /></label>
        <label>New password (optional)<input name="newPassword" type="password" minLength="8" autoComplete="new-password" /></label>
        <button>Save profile</button>
      </form>
      {role === 'customer' && (
        <section className="card">
          <h3>Saved addresses</h3>
          {(u.addresses || []).map((a, n) => <p key={n}>{a} <button className="danger" onClick={() => removeAddress(n)}>Remove</button></p>)}
          <button onClick={addAddress}>Add address</button>
          <h3>Reward history</h3>
          {u.rewardHistory?.length
            ? u.rewardHistory.map((r, n) => <p key={n}>{r.description}: {r.points} points · {date(r.at)}</p>)
            : <p>No reward activity.</p>}
          <h3>Payment history</h3>
          {data.orders.map(o => <p key={o._id}>#{o._id.slice(-8)} · {money(o.total)} · {o.method || 'Not selected'} · {o.paid ? 'Paid' : 'Pending / unpaid'}</p>)}
        </section>
      )}
    </>
  );
}
