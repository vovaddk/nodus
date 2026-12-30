// The caller knows the element behind the id; the type only saves a cast at every call.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
export function byId<T extends Element = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} is missing`);
  return el as unknown as T;
}

const places = new Map<string, Element>();
const written = new Map<string, string>();

/** Writes texts and drawings into their places; what has not changed stays untouched. */
export function write(out: Record<string, string>): void {
  for (const [id, content] of Object.entries(out)) {
    if (written.get(id) === content) continue;
    let el = places.get(id);
    if (!el) {
      el = document.querySelector(`[data-out="${id}"]`) ?? undefined;
      if (!el) throw new Error(`No element for data-out="${id}"`);
      places.set(id, el);
    }
    written.set(id, content);
    el.innerHTML = content;
  }
}

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** Tells a screen reader the result, once the visitor has stopped moving things. */
export function announcer(id: string, wait = 900): (text: string) => void {
  const el = byId(id);
  let timer = 0;
  return (text) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (el.textContent !== text) el.textContent = text;
    }, wait);
  };
}
