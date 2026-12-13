import { useStore, updateItem, editItem, editRecipe } from '../store.js';
import { money } from '../lib/format.js';

function addItem(e) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  d.half = Number(d.half);
  d.full = Number(d.full);
  updateItem(null, d);
}

export default function ManageMenu() {
  const { data, formEpoch } = useStore();
  const featured = data.menu.filter(i => i.featured).length;
  return (
    <>
      <h2>Update menu</h2>
      <p className="muted">Featured items shown on customer home: {featured || 'default 8'} (recommended: 8). Remaining items appear under "View full menu card".</p>
      <form className="card" key={formEpoch} onSubmit={addItem}>
        <h3>Add food item</h3>
        <div className="row">
          <input name="name" placeholder="Name" required />
          <input name="category" placeholder="Category" required />
          <input name="half" type="number" min="1" placeholder="Half price" />
          <input name="full" type="number" min="1" placeholder="Full price" required />
          <button>Add item</button>
        </div>
      </form>
      <div className="grid">
        {data.menu.map(i => (
          <div className="card" key={i._id}>
            <h3>{i.name}</h3>
            <p>{i.category} · {i.half ? money(i.half) + ' / ' : ''}{money(i.full)}</p>
            <div className="row">
              <button className="" onClick={() => updateItem(i._id, { available: !i.manualAvailable })}>{i.manualAvailable ? 'Mark unavailable' : 'Mark available'}</button>
              <button className="alt" onClick={() => editItem(i._id)}>Edit</button>
              <button className="danger" onClick={() => { if (confirm('Remove item?')) updateItem(i._id, { deleted: true }); }}>Delete</button>
            </div>
            <button className="alt" onClick={() => editRecipe(i._id)}>Configure recipe</button>
            <button className={i.featured ? 'orange' : 'alt'} onClick={() => updateItem(i._id, { featured: !i.featured })}>{i.featured ? '⭐ Featured (remove)' : '☆ Mark as featured'}</button>
          </div>
        ))}
      </div>
    </>
  );
}
