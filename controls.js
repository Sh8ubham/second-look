// Small helpers shared by the page: elements, animation, and a number field with a slider.
export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  n.append(...kids.filter((k) => k != null)); return n;
}
export function svg(tag, attrs = {}, text) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text; return n;
}

// Moves a list of numbers to new values. A new call takes over from wherever the last one got to.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export function mover(draw, ms = 260) {
  let now = null, frame = 0;
  return (to, instant = false) => {
    cancelAnimationFrame(frame);
    if (!now || now.length !== to.length || instant || calm.matches || document.hidden) { now = to; draw(now); return; }
    const from = now, start = performance.now();
    const step = (t) => {
      const p = Math.min(1, Math.max(0, (t - start) / ms)), e = 1 - (1 - p) ** 3;
      now = p === 1 ? to : from.map((v, i) => v + (to[i] - v) * e); draw(now);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
}

let ids = 0;
export function field({ label, hint, min, max, step = 1, slider = true, onInput }) {
  const id = `f${++ids}`;
  const num = el('input', { id, type: 'number', min, step: 'any', inputmode: 'decimal', 'aria-describedby': `${id}e${hint ? ` ${id}h` : ''}` });
  const range = slider ? el('input', { type: 'range', min, max, step, 'aria-label': `${label}, slider` }) : null;
  const err = el('p', { id: `${id}e`, class: 'field-error' });
  const paint = () => { if (range) range.style.setProperty('--fill', `${((range.value - range.min) / (range.max - range.min)) * 100}%`); };
  num.addEventListener('input', () => { if (range) { range.value = num.value; paint(); } onInput(num.value === '' ? NaN : Number(num.value)); });
  range?.addEventListener('input', () => { num.value = range.value; paint(); onInput(Number(range.value)); });
  return {
    node: el('div', { class: `field${slider ? ' has-slider' : ''}` }, el('label', { for: id }, label), num, range, hint ? el('p', { id: `${id}h`, class: 'hint' }, hint) : null, err),
    input: num,
    set(v) { num.value = Number.isFinite(v) ? v : ''; if (range) { if (v > Number(range.max)) range.max = v * 2; range.value = v; paint(); } },
    limit(v) { if (range) { range.max = v; range.value = num.value; paint(); } },
    error(m) { err.textContent = m ?? ''; if (m) num.setAttribute('aria-invalid', 'true'); else num.removeAttribute('aria-invalid'); },
  };
}

let timer;
export function toast(message) { const t = document.getElementById('toast'); t.textContent = message; t.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 4200); }
export async function copy(text, done) { try { await navigator.clipboard.writeText(text); toast(done); return true; } catch { toast('Your browser blocked copying. Allow clipboard access and try again.'); return false; } }
export const remember = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private browsing: nothing is kept */ } } };

// Tells screen readers the result once typing or dragging stops, not on every step.
let spoken = null, speakTimer;
export function announce(text) { clearTimeout(speakTimer); speakTimer = setTimeout(() => { const t = document.getElementById('spoken'); if (spoken !== null && spoken !== text) t.textContent = text; spoken = text; }, 700); }
