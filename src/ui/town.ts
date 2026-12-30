import { placeOf } from '../core/config.ts';
import { townById } from '../core/towns.ts';
import { byId } from './dom.ts';
import { change, subscribe } from './store.ts';

const list = byId<HTMLSelectElement>('town');

/** A list is as wide as its longest name; inside a sentence it must be as wide as its own. */
function fit(): void {
  const name = list.selectedOptions[0]?.text ?? '';
  const pen = document.createElement('canvas').getContext('2d');
  if (!pen) return;
  const style = getComputedStyle(list);
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  list.style.width = `${Math.ceil(pen.measureText(name).width) + 4}px`;
}

export function startTown(): void {
  const own = byId<HTMLOptionElement>('own-place');
  list.addEventListener('change', () => {
    const town = townById(list.value);
    if (town) change({ place: placeOf(town) });
  });
  subscribe(({ config }, before) => {
    if (before?.config.place === config.place) return;
    const { id } = config.place;
    own.hidden = own.disabled = id !== null;
    list.value = id ?? 'own';
    fit();
  });
  void document.fonts.ready.then(fit);
}
