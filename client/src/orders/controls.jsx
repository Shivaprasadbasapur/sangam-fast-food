// The buttons and boxes each role gets on an order card.
import { action, rejectOrder, assignPartner, cancelOrder, cancelUnpaid, reorder, set, get, ost, setOst } from '../store.js';
import { FINISHED } from '../lib/format.js';
import Icon from '../components/Icon.jsx';
import CodeBox from './CodeBox.jsx';
import { payBox } from './PayBox.jsx';

// Opens a hidden form on the card (rating or reply), then scrolls to it.
export function toggleForm(id, kind, cardOpen) {
  const show = !ost(id)[kind];
  setOst(id, { [kind]: show, ...(cardOpen ? {} : { open: true }) });
  if (show) setTimeout(() => {
    const box = document.getElementById((kind === 'rate' ? 'rf-' : 'rpf-') + id);
    box?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    box?.querySelector('textarea')?.focus();
  });
}

export function controlsFor(o, role, cardOpen) {
  const id = o._id, list = [];
  const push = (key, label, onClick, cls = '') => list.push(<button key={key} className={cls} onClick={onClick}>{label}</button>);
  const act = (name, label, cls) => push(name, label, () => action(id, name), cls);
  const upiWait = o.method === 'UPI' && !o.paid;

  const pay = payBox(o, role);
  if (pay) list.push(pay);
  if (role === 'delivery' && o.status === 'Reached location' && o.codeInfo) list.push(<CodeBox key="code" order={o} role={role} />);

  if (role === 'owner') {
    if (upiWait && o.method && o.status !== 'Accepted' && !['Cancelled', 'Rejected', 'Awaiting payment'].includes(o.status)) {
      list.push(<p key="utr">Check ₹{Number(o.total).toFixed(2)} in your bank. UTR: <strong>{o.paymentRef || ''}</strong></p>);
      act('upireceived', 'UPI money received');
    }
    if (o.status === 'Placed') { act('accept', 'Accept'); push('reject', 'Reject', () => rejectOrder(id), 'danger'); }
    if (o.status === 'Preparing') { act('extend', '+5 minutes', 'alt'); act('ready', 'Food ready'); }
    if (o.status === 'Ready' && o.deliveryType === 'pickup') {
      if (o.paid) act('pickupdone', 'Complete pickup');
      else if (!upiWait) act('pickupcash', 'Cash received');
    }
    if (o.status === 'Ready' && !o.partner && o.deliveryType !== 'pickup') push('assign', 'Assign partner', () => assignPartner(id), 'orange');
    if (o.cancelRequest && !o.cancelDecision) { act('cancelapprove', 'Approve cancellation'); act('canceldecline', 'Decline cancellation', 'alt'); }
  }
  if (role === 'delivery') {
    const next = { 'Ready': ['assign', 'Accept delivery'], 'Assigned': ['pickup', 'Picked up'], 'Picked up': ['out', 'Out for delivery'], 'Out for delivery': ['arrive', 'Reached location'] }[o.status];
    if (next && !(o.status === 'Ready' && (o.partner || o.deliveryType === 'pickup'))) act(...next);
    if (o.status === 'Reached location' && !(o.codeInfo && !o.codeInfo.verified)) {
      if (o.codeInfo?.verified) list.push(<p key="ok" className="codeok"><Icon name="circle-check" /> Delivery code is valid</p>);
      if (o.paid) act('deliver', 'Confirm delivery');
      else if (upiWait) list.push(<p key="wait">Waiting for the owner to verify the UPI payment.</p>);
      else act('cash', 'Cash received');
    }
    if (o.status === 'Offered') { act('acceptoffer', 'Accept assignment'); act('declineoffer', 'Decline assignment', 'alt'); }
  }
  if (role === 'customer') {
    if (o.status === 'Awaiting payment') {
      push('paynow', 'Pay now', () => { set({ tab: 'Track Order', navEpoch: get().navEpoch + 1 }); }, 'orange');
      push('cancelunpaid', 'Cancel order', () => cancelUnpaid(id), 'alt');
    } else if (['Placed', 'Preparing', 'Ready'].includes(o.status) && !o.cancelRequest) {
      push('cancelreq', 'Request cancellation', () => cancelOrder(id), 'alt');
    }
    if (FINISHED.includes(o.status)) push('reorder', <><Icon name="repeat" /> Reorder</>, () => reorder(id), 'orange');
    if (o.status === 'Delivered' && !o.rating) push('rate', <><Icon name="star" /> Rate order</>, () => toggleForm(id, 'rate', cardOpen), 'alt');
  }
  return list;
}
