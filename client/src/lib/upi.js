// The hotel's UPI account. To change it, edit SHOP_UPI and replace public/upi-qr.png.
import qrcode from '../vendor/qrcode.js';

export const SHOP_UPI = { id: '9663574733@ybl', name: 'ROHIT HOSUR', link: 'upi://pay?pa=9663574733@ibl&pn=ROHIT%20HOSUR&cu=INR' };

// Each order gets its own QR with the amount inside, so the UPI app fills it in automatically.
export const upiLink = o => `${SHOP_UPI.link}&am=${Number(o.total).toFixed(2)}&tn=Order%20${o._id.slice(-8).toUpperCase()}`;

export function amountQr(o) {
  const qr = qrcode(0, 'M');
  qr.addData(upiLink(o));
  qr.make();
  return qr.createDataURL(6, 24);
}
