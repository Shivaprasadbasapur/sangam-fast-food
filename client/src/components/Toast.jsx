import { useStore } from '../store.js';

export default function Toast() {
  const { toast } = useStore();
  return <aside id="toast" role="status" style={toast ? { display: toast.visible ? 'block' : 'none' } : undefined}>{toast?.text}</aside>;
}
