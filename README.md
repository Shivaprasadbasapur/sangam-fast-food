# Sangam SmartBite — refined edition

Local college project, based on the recently generated Sangam SmartBite ZIP. Retains its green/cream/orange theme and existing MongoDB database model names. The uploaded COD edition was reviewed as a reference; this is not a wholesale replacement with its code.

## React version

The frontend is now written in React (`client/src/`). The screens, styles, server (`server.js`, `flow.js`) and database are the same as before.

**Run it** (same as before):
1. `npm install`
2. Copy `.env.example` to `.env` and set your values (skip if you already have a `.env`: copy your old one here).
3. Start MongoDB, then `npm start`, and open http://localhost:3000 (press Ctrl+F5 once so the browser drops the old files).

`public/app.bundle.js` is already built, so no build step is needed to run it.

**Change the UI:** edit files in `client/src/`, then `npm run build` (or `npm run dev` to rebuild on every save) and refresh the browser.

| Folder | What is inside |
|---|---|
| `client/src/store.js` | shared state and all server calls |
| `client/src/screens/` | Menu, Cart, Orders, Profile, Management, Calendar and other pages |
| `client/src/orders/` | order card, payment steps, delivery code, rating |
| `client/src/components/` | header, bottom bar, food dialog, offer bar, pop-up |
| `client/src/lib/upi.js` | the UPI ID for payments |
| `client/src/data/menuPhotos.js` | dish photo links |

Notes: where older sections below mention `public/refined.js`, `public/payment.js` or `public/qrcode.js`, use the `client/src` files above. The old separate Payment and Order Successful pages could no longer be reached (payment happens on Track Order after the owner accepts), so they were not carried over.

## Start in VS Code (Windows)
1. Extract this ZIP. Open the extracted Sangam-SmartBite-Refined folder in VS Code.
2. Install Node.js 18+ and MongoDB Community Server (or use MongoDB Atlas). MongoDB Compass alone is not a database server.
3. Open Terminal > New Terminal, run `npm install`.
4. Optional: copy `.env.example` to `.env` and configure MONGO_URI, JWT_SECRET and initial account credentials. Default database: mongodb://127.0.0.1:27017/sangam_smartbite. For a separate test database, use `sangam_smartbite_refined` in the URI.
5. Start MongoDB (Windows service: `net start MongoDB` in an administrator terminal). Run `npm start` from the project folder. Open http://localhost:3000.
6. Customer: sign up. Owner: owner@sangam.com / Owner@123. Delivery: delivery@sangam.com / Delivery@123. Use separate browser profiles or tabs for testing roles. Change demo passwords before deployment. The seed creates accounts only if absent; prior passwords are retained.

## What's new
- Menu cards retain illustrative food icons and the original palette. Starting price without /half, Choose + dialog with portion, quantity and live total, favourites stored per customer, search/diet/category filters, fixed customer bottom navigation and cart summary.
- Account cart persistence, multiple saved addresses, pickup, special instructions, coupons, reward and payment histories, scratch bonus, cancellation requests, rejection reason, owner reply to feedback, password change.
- Ingredient inventory and recipes, stock validation and deduction at order placement, refund of reserved stock on rejection/approved cancellation, low stock warning, manual availability; ingredients/recipes must be configured by owner. Shop maintenance mode. Partner account creation, activation and manual offers as well as self-assignment; owner sales summary, customer list and recent audit entries.
- Existing priority ₹30, countdown and extension, sales calendar, order tracking, reorder, COD and simulated UPI/card payment.

## Payment flow (demo)
Cart > Place order > Payment page > Order Successful. The order is created once with status `Awaiting payment`; choosing COD, UPI or Card updates that same order to `Placed` and saves `method`, `paid`, `paymentStatus`, `paymentRef` and `paidAt` on it. The owner sees it only after this step. COD stays Pending until cash is collected. UPI is real: the customer scans a QR made for that order (amount filled in, using `public/qrcode.js`, MIT licence; `public/upi-qr.png` is the plain fallback), pays, and enters the 12-digit UTR. The order stays Pending until the owner checks the bank and taps **UPI money received**; delivery or pickup cannot be completed before that. Card is simulated and card details are never sent to the server. To change the UPI account, replace `public/upi-qr.png` and edit `SHOP_UPI` in `public/payment.js`. Unpaid orders can be paid or cancelled from Track Order; they hold stock and redeemed points until then. Set `DELIVERY_CHARGE` in `.env` to add a delivery fee (default 0 = free).

## Manual acceptance test
Use separate browser profiles or independent tabs. Create a customer, save a favourite, choose half/full, add items and refresh; cart and favourite should persist. Place COD delivery, owner accepts, extends timer, marks ready, partner accepts/picks up/out/arrives/collects cash/completes; verify customer status and feedback. Repeat using UPI and Card (no cash button), self pickup (owner completes), manual delivery offer and declined assignment. Test shop closing, maintenance, unavailable items, recipe stock, coupon, cancellation, scratch reward and profile change. Check calendar and management reports. Back up existing MongoDB database before use.

## Important limits / verification
JavaScript syntax checked with Node.js. Full API/browser/MongoDB integration tests could not run here: MongoDB is not installed and npm packages were not cached. Do not interpret prior COD edition test reports as tests of this edition. Online payment is a simulation, no real money/refunds or GPS. Food visuals are illustrative icons and unclear original menu prices need verification. Inventory is reserved at placement rather than acceptance; no multi-document crash-safe transaction, recovery, database migration, backup/restore tooling or complete automated integration/browser suite is included. A single Node process serializes authenticated writes; multiple servers are not supported. Audit covers order actions and ingredient edits, not all changes. Notifications are order event history without read/unread persistence. No photo uploads, real payment gateway, SMS or push. Coupons are flat discounts; highest eligible coupon/automatic discount applies and reward redemption may also apply. Coupon discount is validated at checkout and not previewed in cart. No bestseller/recently ordered section or separate category CRUD; categories can be assigned on adding items. This is a refined prototype, not production-ready.

## Latest changes

- **Hotel hours (owner chooses the mode in Live Orders):** *Automatic* = open daily 4:00 AM to 10:00 PM (India time); one minute after 10:00 PM customers see only a big "Hotel is closed" page with a countdown and the server refuses new orders and payments. In Automatic mode the owner can keep the hotel open longer with +30 min / +1 hour / +2 hours (up to 6 hours past closing) and cancel the extension. *Manual* = the owner opens or closes the hotel by hand and the schedule is ignored. The owner always keeps full access (menu, orders, management) and sees a red "Hotel is closed" bar. Change the automatic hours with `OPEN_HOUR` and `CLOSE_HOUR` in `.env`.
- **Home menu:** 8 popular items first, then "View full menu card". The owner can pick the items with "Mark as featured" in Update Menu.
- **Offers bar:** the owner's active coupons scroll one at a time at the top for customers.
- **Coupons:** the coupon discount is added on top of the automatic discounts and is shown live in the cart.
- **Order cards (customer, owner, delivery):** new interactive card with journey steps, item/bill details, delivery boy details (tap "Delivery"), "Track order history" dropdown, scratch reward, reorder and rating (stars + feedback). History has filters, search and totals.
- Fonts (Baloo 2, Poppins) and icons (Tabler) are bundled in `public/` so the site works offline.

- **`payments` collection (MongoDB):** every confirmed payment gets its own record (order, customer, amount, method, status Paid/Pending, transaction ref, paid time, order status). It is created when the payment method is confirmed, updated when COD cash is received or the order status changes, and old orders are copied into it when the server starts. The same fields also stay on the order.

- **Delivery verification code:** when the delivery boy taps "Reached location", the server makes a 6-digit code and e-mails it to the customer only (stored hashed; the delivery boy and owner never receive it). The customer types it in Track Order; the delivery boy then gets a "Valid code" pop-up and only then can use "Confirm delivery" / "Cash received". The code lasts 30 minutes, 5 wrong tries lock it, and "Send a new code" works 3 times. If the e-mail cannot be sent (or e-mail is not set up) the code is shown inside the customer's own app instead. Set `SMTP_*` in `.env` (see `.env.example`; for Gmail use an App Password) and check it with `npm run test-email you@example.com`. Run `npm install` again (new package: nodemailer). The customer sees the delivery boy's phone and vehicle number only while the order is active; the phone is hidden after delivery.
