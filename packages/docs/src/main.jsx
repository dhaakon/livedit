import { createRoot } from 'react-dom/client';
import '@dhaakon/ui/styles.css';
import './docs.css';
import { App } from './App.jsx';
import { configure } from '../../bar/src/api.js';
import { mount } from '../../bar/src/mount.jsx';
import { createDemoDaemon } from './demo.js';

createRoot(document.getElementById('root')).render(<App />);

// The real edit bar, on a simulated daemon. `?bar=open` starts it expanded
// (it normally waits as a small tab in the corner); `?theme=dark|light`
// overrides the OS setting for both the page and the bar.
const params = new URLSearchParams(location.search);
const theme = ['light', 'dark'].includes(params.get('theme')) ? params.get('theme') : 'auto';
if (theme !== 'auto') document.documentElement.dataset.theme = theme;
if (params.get('bar') === 'open') {
  try {
    localStorage.setItem('live-edits-hidden', 'false');
  } catch {
    /* private mode: stays a tab */
  }
}
configure({ base: './demo/', agent: 'the demo', ...createDemoDaemon() });
mount({ theme, fonts: false });
