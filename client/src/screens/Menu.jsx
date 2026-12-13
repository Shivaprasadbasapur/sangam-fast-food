import { useStore, set, toggleFavorite } from '../store.js';
import { dietOf } from '../lib/format.js';
import FoodVisual from '../components/FoodVisual.jsx';

const FEATURED_DEFAULT = ['Veg Fried Rice', 'Egg Fried Rice', 'Chicken Fried Rice', 'Veg Hakka Noodles', 'Chicken Noodles', 'Gobi Manchurian', 'Chicken 65', 'Egg Bhurji'];

function featuredItems(menu) {
  let f = menu.filter(i => i.featured);
  if (f.length) return f;
  f = FEATURED_DEFAULT.map(n => menu.find(i => i.name === n)).filter(Boolean);
  for (const i of menu) {
    if (f.length >= 8) break;
    if (!f.includes(i)) f.push(i);
  }
  return f;
}

function FoodCard({ item, open, favorite }) {
  const diet = dietOf(item);
  return (
    <article className="card food refined-food">
      <div className="food-art">
        <span className="diet">{diet === 'Veg' ? '🟢' : diet === 'Egg' ? '🟡' : '🔴'} {diet}</span>
        <button aria-label="Toggle favourite" className="heart" onClick={() => toggleFavorite(item._id)}>{favorite ? '♥' : '♡'}</button>
        <FoodVisual item={item} />
      </div>
      <div className="food-body">
        <h3>{item.name}</h3>
        <p className="muted">{item.description || item.category}</p>
        {!item.available && <span className="badge">OUT OF STOCK</span>}
        <div className="food-footer">
          <strong className="price">₹{Math.min(...[item.half, item.full].filter(x => x > 0))}</strong>
          <button className="choose" disabled={!item.available || !open} onClick={() => set({ dialogItem: item })}>Choose +</button>
        </div>
      </div>
    </article>
  );
}

export default function Menu() {
  const { data, tab, category, diet, searchText, fullMenu } = useStore();
  const open = data.shop.open && !data.shop.maintenance;
  const categories = ['All', ...new Set(data.menu.map(i => i.category))];
  const favorites = data.user.favorites || [];
  const items = data.menu.filter(i => (tab !== 'Saved' || favorites.includes(i._id)) && (category === 'All' || i.category === category)
    && (diet === 'All' || dietOf(i) === diet) && i.name.toLowerCase().includes(searchText.toLowerCase()));
  const home = tab === 'Menu' && category === 'All' && diet === 'All' && searchText.trim() === '';
  const card = i => <FoodCard key={i._id} item={i} open={open} favorite={favorites.includes(i._id)} />;
  const showFull = value => { set({ fullMenu: value }); if (value) window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const none = <p>No items found.</p>;

  let grid, more = null;
  if (home && !fullMenu) {
    grid = <><h2 className="menu-heading">⭐ Popular items</h2>{featuredItems(data.menu).map(card)}</>;
    more = <button className="orange big" onClick={() => showFull(true)}>📖 View full menu card</button>;
  } else if (home) {
    const cats = [...new Set(items.map(i => i.category))];
    grid = cats.length
      ? cats.flatMap(c => [<h2 key={'h-' + c} className="menu-heading">{c}</h2>, ...items.filter(i => i.category === c).map(card)])
      : none;
    more = <button className="alt big" onClick={() => showFull(false)}>↑ Show popular items only</button>;
  } else {
    grid = items.length ? items.map(card) : none;
  }

  return (
    <>
      <section className="hero">
        <span className="badge">{open ? 'Open now' : 'Currently closed'}</span>
        <h1>{tab === 'Saved' ? 'Your favourites' : 'What are you craving?'}</h1>
        <p>Freshly prepared favourites from Sangam Fast Food.</p>
      </section>
      {!open && <p className="closed">Restaurant closed or under maintenance. Ordering is disabled.</p>}
      <div className="row">
        <input id="search-food" placeholder="Search the menu" value={searchText} onChange={e => set({ searchText: e.target.value })} />
        <select value={diet} onChange={e => set({ diet: e.target.value })}>
          {['All', 'Veg', 'Egg', 'Non-Veg'].map(d => <option key={d}>{d}</option>)}
        </select>
        <select value={category} onChange={e => set({ category: e.target.value })}>
          {categories.map(c => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div id="food-grid" className="grid">{grid}</div>
      <div id="menu-more" className="menu-more">{more}</div>
    </>
  );
}
