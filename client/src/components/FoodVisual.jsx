import { useState } from 'react';
import { foodIcon } from '../lib/format.js';
import { menuPhotos } from '../data/menuPhotos.js';

// Food icon with the dish photo on top. The icon stays if the photo cannot load.
export default function FoodVisual({ item }) {
  const url = menuPhotos[item.name];
  const [failed, setFailed] = useState('');
  return (
    <>
      <div className="icon">{foodIcon(item)}</div>
      {url && failed !== url && (
        <img className="dish-photo" src={url} alt={`${item.name} — representative photo`} referrerPolicy="no-referrer" onError={() => setFailed(url)} />
      )}
    </>
  );
}
