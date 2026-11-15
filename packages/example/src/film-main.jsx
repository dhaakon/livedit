import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { useTransport } from '@dhaakon/motion/react';
import '@dhaakon/ui/styles.css';
import { Film } from './film/Film.jsx';
import { DURATION, FPS } from './film/script.js';

// The film alone at 1920×1080. It plays on a loop; with ?export it waits,
// and scripts/render-film.mjs asks for one exact frame at a time.
const exporting = new URLSearchParams(location.search).has('export');

function Director() {
  const transport = useTransport();
  useEffect(() => {
    const settle = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.__film = {
      fps: FPS,
      frames: Math.round((DURATION / 1000) * FPS),
      async seek(frame) {
        transport.pause();
        transport.seekFrame(frame);
        await settle();
        return transport.timecode;
      },
    };
    if (!exporting) transport.play();
    return () => delete window.__film;
  }, [transport]);
  return null;
}

createRoot(document.getElementById('root')).render(
  <Film loop={!exporting}>
    <Director />
  </Film>,
);
