import { useEffect } from 'react';
import { useStore, roleOf } from './store.js';
import Header from './components/Header.jsx';
import { ClosedBar, OfferBar } from './components/Bars.jsx';
import Toast from './components/Toast.jsx';
import CustomerNav from './components/CustomerNav.jsx';
import Popup from './components/Popup.jsx';
import FoodDialog from './components/FoodDialog.jsx';
import { Landing, Login } from './screens/Auth.jsx';
import Menu from './screens/Menu.jsx';
import Cart from './screens/Cart.jsx';
import Profile from './screens/Profile.jsx';
import Notifications from './screens/Notifications.jsx';
import Closed from './screens/Closed.jsx';
import Orders from './screens/Orders.jsx';
import ManageMenu from './screens/ManageMenu.jsx';
import Calendar from './screens/Calendar.jsx';
import Management from './screens/Management.jsx';

export const isClosed = s => !!s.data?.hours && !s.data.hours.open;

function Screen({ s }) {
  if (!s.data) {
    if (s.view.name === 'landing') return <Landing />;
    if (s.view.name === 'login') return <Login key={`${s.view.role}-${s.view.signup}`} role={s.view.role} signup={s.view.signup} />;
    return null;
  }
  const role = roleOf(s), tab = s.tab;
  if (role === 'customer') {
    if (isClosed(s) && ['Menu', 'Saved', 'Cart'].includes(tab)) return <Closed />;
    if (tab === 'Menu' || tab === 'Saved') return <Menu />;
    if (tab === 'Cart') return <Cart />;
    if (tab === 'Profile') return <Profile />;
    if (tab === 'Notifications') return <Notifications />;
    return <Orders />;
  }
  if (tab === 'Management') return <Management />;
  if (tab === 'Profile') return <Profile />;
  if (tab === 'Update Menu') return <ManageMenu />;
  if (tab === 'Calendar') return <Calendar />;
  return <Orders />;
}

export default function App() {
  const s = useStore();
  const customer = roleOf(s) === 'customer';
  useEffect(() => { document.body.classList.toggle('customer-mode', customer); }, [customer]);
  return (
    <>
      <Header />
      <ClosedBar />
      <OfferBar />
      <main id="app"><Screen key={s.navEpoch} s={s} /></main>
      <Toast />
      {customer && <CustomerNav />}
      {customer && s.dialogItem && <FoodDialog key={s.dialogItem._id} item={s.dialogItem} />}
      {s.popup && <Popup />}
    </>
  );
}
