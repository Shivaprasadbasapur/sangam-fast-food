import { useState } from 'react';
import { useStore, set } from '../store.js';
import { money } from '../lib/format.js';

export default function Calendar() {
  const { data, month } = useStore();
  const [report, setReport] = useState('');
  const y = month.getFullYear(), m = month.getMonth();
  const start = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
  const dayOrders = d => data.orders.filter(o => new Date(o.createdAt).toDateString() === d.toDateString());
  const shift = n => { setReport(''); set({ month: new Date(y, m + n, 1) }); };
  const showReport = n => {
    const d = new Date(y, m, n), o = dayOrders(d);
    setReport(`${d.toLocaleDateString()} · ${o.length} orders · Sales ${money(o.filter(x => x.status === 'Delivered' && x.paid).reduce((s, x) => s + x.total, 0))}`);
  };
  return (
    <>
      <h2>Sales calendar</h2>
      <div className="card">
        <div className="row">
          <button className="" onClick={() => shift(-1)}>Previous</button>
          <h3>{month.toLocaleString('en', { month: 'long', year: 'numeric' })}</h3>
          <button className="" onClick={() => shift(1)}>Next</button>
        </div>
        <div className="calendar">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => <div key={x}>{x}</div>)}
          {Array.from({ length: start }, (_, i) => <div key={'blank' + i} />)}
          {Array.from({ length: days }, (_, i) => (
            <button key={i} className="alt" onClick={() => showReport(i + 1)}>{i + 1}<small>{dayOrders(new Date(y, m, i + 1)).length} orders</small></button>
          ))}
        </div>
        <p id="report">{report || 'Select a date for sales.'}</p>
      </div>
      <div className="grid">
        <div className="card">Registered customers<h2>{data.users}</h2></div>
        <div className="card">Lifetime orders<h2>{data.orders.length}</h2></div>
      </div>
    </>
  );
}
