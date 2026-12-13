import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { start } from './store.js';

createRoot(document.getElementById('root')).render(<App />);
start();
