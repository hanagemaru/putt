// Imported only for the preview-only sample route. No game engine or ranking setup.
import { Round } from './round';
import { tourById } from './course/tour-holes';
import { language } from './i18n';
import { ensurePixelFont } from './pixel-font';
import { renderRoundResult } from './round-result-view';

const tour = tourById(new URLSearchParams(location.search).get('tour'));
const sample = new Round(tour.seeds);
for (let index = 0; index < tour.seeds.length; index++) {
  const par = [4,3,5,4,4,3,5,4,4][index];
  const conceded = new URLSearchParams(location.search).get('review') === '1' && index === 2;
  // Include eagle, birdie, even, bogey and double bogey in every preview.
  const delta = [-1,0,0,2,-2,1,1,0,2][index];
  sample.recordHole(par, conceded ? par * 2 : par + delta, !conceded);
  sample.next();
}
ensurePixelFont(language());
for (const id of ['hud', 'home-button', 'camera-controls', 'stroke-camera-controls', 'rotate-overlay']) {
  document.getElementById(id)?.remove();
}
renderRoundResult(sample, tour);
const note = document.getElementById('score-note')!;
note.textContent = [note.textContent, 'PREVIEW'].filter(Boolean).join(' / ');
for (const id of ['score-course', 'score-again', 'score-home']) {
  document.getElementById(id)?.addEventListener('click', () => {
    const url = new URL(location.href);
    url.search = id === 'score-again' ? new URLSearchParams({ tour: tour.id }).toString() : id === 'score-course' ? 'menu=tour' : '';
    location.assign(url.toString());
  });
}
