import { useEffect, useState } from 'react';
import { useStore, go, refresh } from '../store.js';
import Icon from '../components/Icon.jsx';

const pad = n => String(n).padStart(2, '0');
let closedPing = 0;

function Countdown({ next }) {
  const left = () => Math.max(0, new Date(next) - Date.now());
  const [ms, setMs] = useState(left);
  useEffect(() => {
    const tick = () => {
      const value = left();
      setMs(value);
      if (value === 0 && Date.now() - closedPing > 5000) { closedPing = Date.now(); refresh(true).catch(() => {}); }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [next]);
  const t = Math.floor(ms / 1000);
  return <div className="count"><span>Opens in</span><b id="closed-clock">{`${pad(Math.floor(t / 3600))}:${pad(Math.floor((t % 3600) / 60))}:${pad(t % 60)}`}</b></div>;
}

export default function Closed() {
  const h = useStore().data.hours;
  return (
    <section className="closed-page">
      <div className="moon"><Icon name="moon-stars" /></div>
      <h1>Hotel is closed</h1>
      <p className="cs">
        {h.nextOpenAt
          ? <>We take orders every day from <b>{h.openLabel}</b> to <b>{h.closeLabel}</b>.</>
          : 'The hotel is not taking orders right now. Please check back soon.'}
      </p>
      {h.nextOpenAt && <Countdown next={h.nextOpenAt} />}
      <p className="cn">The menu will appear here as soon as we open. Your earlier orders can still be tracked.</p>
      <button onClick={() => go('Track Order')}>Track my orders</button>
    </section>
  );
}
