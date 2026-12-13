import { useStore, set } from '../store.js';
import Icon from './Icon.jsx';

export default function Popup() {
  const { popup } = useStore();
  return (
    <div className="popup-back">
      <div className="popup" role="alertdialog" aria-live="assertive">
        <div className="pk"><Icon name="circle-check" /></div>
        <h2>{popup.title}</h2>
        <p>{popup.msg}</p>
        <button autoFocus onClick={() => set({ popup: null })}>OK</button>
      </div>
    </div>
  );
}
