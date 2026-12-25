import { hydrateRoot, createRoot } from 'react-dom/client';
import '@dhaakon/ui/styles.css';
import './site.css';
import { App } from './App.jsx';
import { createBar } from './bar.js';
import { createDemo } from './demo.js';

let bar;
const demo = createDemo({
  onView: () => bar.remount(),
  onTurn: () => bar.hush(),
  measure(id) {
    const box = document.querySelector(`[data-edit-id="${id}"]`)?.getBoundingClientRect();
    return box && { x: box.left + scrollX, y: box.top + scrollY, w: box.width, h: box.height };
  },
});
bar = createBar(demo);
bar.prefer(true);
bar.load();

const root = document.getElementById('root');
const app = <App demo={demo} bar={bar} opening={document.documentElement.classList.contains('opening')} />;
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
