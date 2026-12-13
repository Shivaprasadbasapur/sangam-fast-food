import { useEffect, useRef, useState } from 'react';
import { get, set, setCart, toast } from '../store.js';
import { money, dietOf } from '../lib/format.js';
import FoodVisual from './FoodVisual.jsx';

const clamp = v => Math.min(100, Math.max(1, Math.floor(Number(v) || 1)));
const LIMIT = 'Maximum 100 quantity allowed per item and portion.';

export default function FoodDialog({ item }) {
  const ref = useRef(null), timer = useRef(null);
  const portions = ['half', 'full'].filter(p => item[p] > 0);
  const [portion, setPortion] = useState(portions[0]);
  const [qty, setQty] = useState('1');
  const [warning, setWarning] = useState('');

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
    return () => clearTimeout(timer.current);
  }, []);

  const warn = message => {
    setWarning(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setWarning(''), 4000);
  };
  const update = value => {
    if (Number(value) > 100) warn(LIMIT);
    setQty(String(clamp(value)));
  };
  const close = () => ref.current.close();

  const add = () => {
    const n = clamp(qty);
    update(qty);
    const cart = get().cart.map(c => ({ ...c }));
    const line = cart.find(x => x.id === item._id && x.portion === portion);
    if (line && line.qty + n > 100) { warn(LIMIT + ' Reduce the quantity already in your cart.'); return; }
    if (line) line.qty += n;
    else cart.push({ id: item._id, portion, qty: n });
    setCart(cart);
    close();
    toast('Added to cart');
  };

  return (
    <dialog className="food-dialog" ref={ref} onClose={() => set({ dialogItem: null })}>
      <form method="dialog"><button className="close-dialog" aria-label="Close">× Close</button></form>
      <div className="food-art"><FoodVisual item={item} /></div>
      <h2>{item.name}</h2>
      <p>{item.description || item.category}</p>
      <p className="muted">{dietOf(item)} · {item.category}</p>
      <div className="row">
        <select id="portion-choice" value={portion} onChange={e => setPortion(e.target.value)}>
          {portions.map(p => <option key={p} value={p}>{item.half ? (p === 'half' ? 'Half' : 'Full') : 'Regular'} — ₹{item[p]}</option>)}
        </select>
        <button type="button" id="minus-choice" onClick={() => update(Number(qty) - 1)}>−</button>
        <input id="qty-choice" type="number" min="1" max="100" aria-label="Quantity" value={qty}
          onChange={e => (Number(e.target.value) > 100 ? update(e.target.value) : setQty(e.target.value))}
          onBlur={() => update(qty)} />
        <button type="button" id="plus-choice" onClick={() => update(Number(qty) + 1)}>+</button>
      </div>
      <div className="row">
        <strong id="choice-total">{money(item[portion] * Math.max(1, Number(qty) || 1))}</strong>
        <button id="add-choice" className="orange" onClick={add}>Add to cart</button>
      </div>
      <p className="quantity-warning" role="alert" hidden={!warning}>{warning}</p>
    </dialog>
  );
}
