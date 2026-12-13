import { useStore, setShopMode, setShopOpen, extendHotel, clearExtension } from '../store.js';

// Hotel status card at the top of the owner's Live Orders.
export default function ShopCard() {
  const h = useStore().data.hours || {}, on = h.open, manual = h.mode === 'manual';
  const until = h.extendedUntil ? new Date(h.extendedUntil).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <div className={`shop-card ${on ? 'ok' : 'bad'}`}>
      <div className="sc-top">
        <div>
          <p className="t1">Hotel status</p>
          <p className="big">{on ? 'Open now' : 'Hotel is closed'}</p>
          <p className="sub">
            {manual
              ? 'Manual mode: you open and close the hotel yourself. The daily schedule is ignored.'
              : `Automatic mode: open every day ${h.openLabel} – ${h.closeLabel}${until ? ` · extended until ${until}` : ''}.`}
          </p>
        </div>
        <div className="seg">
          <button className={manual ? '' : 'on'} onClick={() => setShopMode('auto')}>Automatic<small>{h.openLabel} – {h.closeLabel}</small></button>
          <button className={manual ? 'on' : ''} onClick={() => setShopMode('manual')}>Manual<small>You decide</small></button>
        </div>
      </div>
      {manual ? (
        <div className="row">
          {h.manualOpen
            ? <button className="danger" onClick={() => setShopOpen(false)}>Close hotel now</button>
            : <button className="orange" onClick={() => setShopOpen(true)}>Open hotel now</button>}
        </div>
      ) : (
        <>
          <p className="t1" style={{ margin: '2px 0 6px' }}>{on || until ? 'Keep open longer' : 'Open again for a while'}</p>
          <div className="row">
            <button className="alt" onClick={() => extendHotel(30)}>+30 min</button>
            <button className="alt" onClick={() => extendHotel(60)}>+1 hour</button>
            <button className="alt" onClick={() => extendHotel(120)}>+2 hours</button>
            {until && <button className="danger" onClick={clearExtension}>Cancel extension</button>}
          </div>
        </>
      )}
    </div>
  );
}
