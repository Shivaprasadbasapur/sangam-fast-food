export const money = x => '₹' + Number(x || 0).toFixed(2);
export const date = x => new Date(x).toLocaleString('en-IN');
export const otime = x => new Date(x).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
export const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

export const FINISHED = ['Delivered', 'Rejected', 'Cancelled'];
export const oid = o => '#' + o._id.slice(-8).toUpperCase();
export const dietOf = i => (/chicken/i.test(i.name) ? 'Non-Veg' : /egg|omelette|half fry/i.test(i.name) ? 'Egg' : 'Veg');
export const foodIcon = i => (i.category === 'Noodles' ? '🍜' : i.category === 'Chicken' ? '🍗' : i.category === 'Soup' ? '🥣' : i.category === 'Egg' ? '🍳' : '🍚');
export const cartCount = cart => cart.reduce((a, c) => a + c.qty, 0);
export const cartTotal = (cart, menu) => cart.reduce((a, c) => a + (menu.find(i => i._id === c.id)?.[c.portion] || 0) * c.qty, 0);
