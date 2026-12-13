import { useEffect, useRef, useState } from 'react';
import { useStore, roleOf, go } from '../store.js';
import Icon from './Icon.jsx';

// Red bar the owner sees while the hotel is closed.
export function ClosedBar() {
  const s = useStore();
  const h = s.data?.hours;
  if (roleOf(s) !== 'owner' || !h || h.open) return <div id="closed-bar" hidden />;
  return (
    <div id="closed-bar">
      <strong><Icon name="lock" />Hotel is closed</strong>
      <span>{h.mode === 'manual' ? 'Manual mode: you switched the hotel off.' : `Automatic mode: open daily ${h.openLabel} – ${h.closeLabel}.`} Customers cannot see the menu or order. You still have full access: add, edit and delete anything.</span>
      <button onClick={() => go('Live Orders')}>Hotel controls: open manually or extend time</button>
    </div>
  );
}

const offerText = o => `🎉 Use code ${o.code} — Flat ₹${o.value} OFF ${o.min > 0 ? 'on orders of ₹' + o.min + ' or more' : 'on any order'}`;

// Offer ticker: the owner's active offers, one at a time, scrolling right to left, then looping.
function Ticker({ offers }) {
  const [step, setStep] = useState(0);
  const ref = useRef(null);
  const offer = offers[step % offers.length];
  useEffect(() => {
    const span = ref.current;
    const next = () => setStep(n => n + 1);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      span.style.animation = 'none';
      span.style.paddingLeft = '0';
      const t = setTimeout(next, 4000);
      return () => clearTimeout(t);
    }
    span.style.animation = 'none';
    void span.offsetWidth;                       // restart the animation
    span.style.animation = `offer-scroll ${Math.max(8, span.offsetWidth / 80)}s linear 1`;
    span.onanimationend = next;
  }, [step]);
  return <div className="offer-track"><span id="offer-text" ref={ref}>{offerText(offer)}</span></div>;
}

export function OfferBar() {
  const s = useStore();
  const offers = roleOf(s) === 'customer' && !(s.data.hours && !s.data.hours.open) ? s.data.offers || [] : [];
  if (!offers.length) return <div id="offer-bar" hidden />;
  const signature = JSON.stringify(offers.map(o => [o.code, o.value, o.min]));
  return <div id="offer-bar"><Ticker key={signature} offers={offers} /></div>;
}
