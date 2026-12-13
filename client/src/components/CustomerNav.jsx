import { useStore, go } from '../store.js';
import { money, cartCount, cartTotal } from '../lib/format.js';

const ITEMS = [['Menu', '⌂', 'Home'], ['Saved', '♡', 'Saved'], ['Cart', '🛒', 'Cart'], ['History', '▤', 'Orders'], ['Profile', '●', 'Profile']];

export default function CustomerNav() {
  const s = useStore(), count = cartCount(s.cart);
  const closed = s.data.hours && !s.data.hours.open && ['Menu', 'Saved', 'Cart'].includes(s.tab);
  return (
    <>
      <nav id="bottom-nav">
        {ITEMS.map(([t, icon, name]) => (
          <button key={t} className={t === s.tab || (t === 'History' && s.tab === 'Track Order') ? 'selected' : ''} onClick={() => go(t)}>
            <span>{icon}{t === 'Cart' && s.cart.length ? <b>{count}</b> : null}</span>{name}
          </button>
        ))}
      </nav>
      <button id="cart-strip" hidden={closed || !s.cart.length || !['Menu', 'Saved'].includes(s.tab)} onClick={() => go('Cart')}>
        <span>{count} items added · {money(cartTotal(s.cart, s.data.menu))}</span><span>View Cart ›</span>
      </button>
    </>
  );
}
