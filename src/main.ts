import { startTown } from './ui/town.ts';
import { startWall } from './ui/wall.ts';

startWall();
startTown();

const loadRest = () => {
  void import('./ui/writing.ts').then(({ startWriting }) => {
    startWriting();
    document.documentElement.dataset.ready = 'true';
  });
};
// Not every Safari in use has it.
if ('requestIdleCallback' in window) window.requestIdleCallback(loadRest, { timeout: 1200 });
else setTimeout(loadRest, 60);
