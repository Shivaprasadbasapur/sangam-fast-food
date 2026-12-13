import { useStore, roleOf, go, logout } from '../store.js';

const TABS = {
  owner: ['Live Orders', 'Update Menu', 'Calendar', 'History', 'Profile'],
  delivery: ['Available Orders', 'Active Delivery', 'History', 'Profile']
};

function NavButtons() {
  const s = useStore(), role = roleOf(s);
  if (!role) return null;
  const logoutButton = <button className="alt" onClick={logout}>Logout</button>;
  if (role === 'customer') {
    return (
      <>
        <button className="" onClick={() => go('Track Order')}>Track Order</button>
        <button className="" onClick={() => go('Notifications')}>Notifications</button>
        {logoutButton}
      </>
    );
  }
  return (
    <>
      {TABS[role].map(t => <button key={t} className={t === s.tab ? 'active' : ''} onClick={() => go(t)}>{t}</button>)}
      {logoutButton}
      {role === 'owner' && <button className="alt" onClick={() => go('Management')}>Management</button>}
    </>
  );
}

export default function Header() {
  return (
    <header>
      <strong>🍜 Sangam <span>SmartBite</span></strong>
      <nav id="nav"><NavButtons /></nav>
    </header>
  );
}
