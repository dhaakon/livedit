import { createRoot } from 'react-dom/client';
import '@dhaakon/ui/styles.css';
import './site.css';
import { Site } from './Site.jsx';
import { configure } from '../../bar/src/api.js';
import { mount } from '../../bar/src/mount.jsx';
import { createDemoDaemon } from '../../docs/src/demo.js';

// `?theme=dark|light` overrides the OS setting for the page and the bar.
const asked = new URLSearchParams(location.search).get('theme');
const theme = ['light', 'dark'].includes(asked) ? asked : 'auto';
if (theme !== 'auto') document.documentElement.dataset.theme = theme;

createRoot(document.getElementById('root')).render(<Site />);

// The real edit bar, on a simulated daemon, so this page can be "edited" too.
configure({ base: './demo/', ...createDemoDaemon() });
mount({ theme, fonts: false });
