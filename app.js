import { review, falsePositiveRisk, FPR_LIMIT } from './model.js';

const plan = { baseline: 10, lift: 10, splitB: 50, looks: 1, success: 20 };
const PRESETS = [
  ['Checked every day', { ...plan, nA: 16000, cA: 1600, nB: 16000, cB: 1715, looks: 8 }],
  ['Uneven split', { ...plan, nA: 20000, cA: 2000, nB: 18900, cB: 2120 }],
  ['Tiny test, big win', { ...plan, nA: 1500, cA: 150, nB: 1500, cB: 190, success: 10 }],
  ['Solid win', { ...plan, nA: 20000, cA: 2000, nB: 20000, cB: 2240 }],
  ['No real change', { ...plan, nA: 40000, cA: 4000, nB: 40000, cB: 4010 }],
];
const KEYS = ['nA', 'cA', 'nB', 'cB', 'baseline', 'lift', 'splitB', 'looks', 'success'];
const $ = (id) => document.getElementById(id), form = $('form');
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const signed = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`;
const count = (n) => n.toLocaleString('en-IN');
const chance = (x) => (x > 0.99 ? 'over 99%' : x < 0.01 ? 'under 1%' : `${Math.round(x * 100)}%`);
let state = fromHash() ?? { ...PRESETS[0][1] };

function fromHash() {
  const q = new URLSearchParams(location.hash.slice(1));
  const o = Object.fromEntries(KEYS.map((k) => [k, q.has(k) ? Number(q.get(k)) : NaN]));
  return KEYS.every((k) => Number.isFinite(o[k])) ? o : null;
}
function node(ns, tag, attrs = {}, text) {
  const n = ns ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  return n;
}
const el = (...a) => node(false, ...a), svg = (...a) => node(true, ...a);

function check(s) {
  const f = form.elements;
  for (const k of KEYS) f[k].removeAttribute('aria-invalid');
  const bad = (k, m) => { f[k].setAttribute('aria-invalid', 'true'); return m; };
  for (const [n, c, v] of [['nA', 'cA', 'A'], ['nB', 'cB', 'B']]) {
    if (!Number.isInteger(s[n]) || s[n] < 1) return bad(n, `Enter how many users saw ${v}.`);
    if (!Number.isInteger(s[c]) || s[c] < 1 || s[c] >= s[n]) return bad(c, `Conversions for ${v} should be at least 1 and fewer than its ${count(s[n])} users.`);
  }
  if (!(s.baseline > 0 && s.baseline < 100)) return bad('baseline', 'Expected rate for A should be between 0% and 100%.');
  if (!(s.lift > 0)) return bad('lift', 'Smallest lift should be above 0%.');
  if (s.baseline * (1 + s.lift / 100) >= 100) return bad('lift', 'That lift would push B past 100%. Use a smaller one.');
  if (!(s.splitB >= 1 && s.splitB <= 99)) return bad('splitB', 'Users sent to B should be between 1% and 99%.');
  if (!Number.isInteger(s.looks) || s.looks < 1 || s.looks > 10) return bad('looks', 'Enter 1 to 10 checks. If you checked more often, use 10 and treat the result as weaker still.');
  if (!(s.success >= 1 && s.success <= 90)) return bad('success', 'Past success rate should be between 1% and 90%.');
  return '';
}

function words(r, s) {
  const need = `A full-size test needs about ${count(r.needPerArm)} users in each group.`;
  return {
    broken: ['Don’t use this result', `B got ${pct(r.srm.shareB)} of users instead of ${s.splitB}%. A gap that size is almost never chance, so something is adding or losing users. Find the cause before reading any numbers.`],
    harm: ['Don’t ship B', `B did worse than A, and the gap is too large to be chance. The real change is likely between ${signed(r.range.low)} and ${signed(r.range.high)}.`],
    replicate: ['Run it again before you ship', `It counts as a win, but tests this small produce a lot of false ones. Around ${chance(r.fpr)} of wins like this would be false alarms. ${need}`],
    ship: ['Ship it, but expect less', `The result holds up. The real lift is likely between ${signed(r.range.low)} and ${signed(r.range.high)}. ${r.exaggeration > 1.03 ? `Wins from a test this size overstate the lift by about ${Math.round((r.exaggeration - 1) * 100)}% on average, if the true lift is the one you planned for.` : ''}`],
    peeked: ['This isn’t a win yet', `You checked ${s.looks} times, and each check is another chance to be fooled. After allowing for that, the result needs p below ${r.alpha.toFixed(3)}, and it has ${r.p.toFixed(3)}. Rerun it with a fixed end date.`],
    'ruled-out': ['Drop it and move on', `The test was big enough. A lift of ${s.lift}% or more is unlikely, because the range tops out at ${signed(r.range.high)}.`],
    unclear: ['This test can’t tell you', `The real change could be anywhere from ${signed(r.range.low)} to ${signed(r.range.high)}. ${need}`],
  }[r.verdict];
}

function drawChart(r, s) {
  const narrow = $('chart').clientWidth < 460, W = narrow ? 360 : 640, H = 128, y = 58, pad = 26;
  const lift = s.lift / 100;
  const lo = Math.min(r.range.low, 0, r.observed), hi = Math.max(r.range.high, lift, r.observed), m = (hi - lo) * 0.08;
  const x = (v) => pad + ((v - lo + m) / (hi - lo + 2 * m)) * (W - 2 * pad);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Lift for B is likely between ${signed(r.range.low)} and ${signed(r.range.high)}. Observed ${signed(r.observed)}. Planned ${signed(lift)}.` });
  const label = (v, yy, text, w = 400) => { const half = text.length * 3.7; g.append(svg('text', { x: Math.min(Math.max(x(v), half), W - half), y: yy, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': w }, text)); };
  g.append(svg('line', { x1: 0, x2: W, y1: y, y2: y, stroke: '#cdd2e4' }));
  g.append(svg('line', { x1: x(0), x2: x(0), y1: y - 24, y2: y + 24, stroke: '#1f2540', 'stroke-width': 2 }));
  g.append(svg('line', { x1: x(lift), x2: x(lift), y1: y - 24, y2: y + 24, stroke: '#1b2a6b', 'stroke-width': 2, 'stroke-dasharray': '4 4' }));
  g.append(svg('rect', { x: x(r.range.low), y: y - 9, width: Math.max(3, x(r.range.high) - x(r.range.low)), height: 18, rx: 4, fill: '#8d9bd8' }));
  g.append(svg('circle', { cx: x(r.observed), cy: y, r: 8, fill: '#1b2a6b', stroke: '#fff', 'stroke-width': 2 }));
  const close = Math.abs(x(0) - x(lift)) < 150;
  label(0, close ? 12 : 26, 'No change'); label(lift, close ? 30 : 26, `Lift you wanted, ${signed(lift)}`);
  label(r.observed, y + 34, `Observed ${signed(r.observed)}`, 700);
  label((r.range.low + r.range.high) / 2, y + 58, `Likely range ${signed(r.range.low)} to ${signed(r.range.high)}`);
  $('chart').replaceChildren(g);
}

function icon(ok) {
  const s = svg('svg', { viewBox: '0 0 24 24', class: 'icon', role: 'img', 'aria-label': ok ? 'Passed' : 'Problem' });
  s.append(svg('circle', { cx: 12, cy: 12, r: 11, fill: ok ? '#1b2a6b' : '#b3122b' }));
  s.append(svg('path', { d: ok ? 'M7 12.5l3.5 3.5L17 9' : 'M12 6v8M12 17v1.6', stroke: '#fff', 'stroke-width': 2.6, fill: 'none' }));
  return s;
}

let readout = '';
function update() {
  const error = check(state);
  $('error').textContent = error && `${error} Until then, the result shown is for your last valid numbers.`;
  $('copy').disabled = $('link').disabled = !!error;
  PRESETS.forEach(([, p], i) => $('presets').children[i].setAttribute('aria-pressed', KEYS.every((k) => p[k] === state[k])));
  if (error) return;
  const s = state;
  const r = review({ ...s, splitB: s.splitB / 100, baseline: s.baseline / 100, lift: s.lift / 100, success: s.success / 100 });
  const [title, why] = words(r, s);
  const claim = `The dashboard says B ${r.observed >= 0 ? 'beat' : 'trailed'} A by ${Math.abs(r.observed * 100).toFixed(1)}% (p ${r.p < 0.001 ? 'under 0.001' : `= ${r.p.toFixed(3)}`}).`;
  $('claim').textContent = claim; $('verdict').textContent = title; $('why').textContent = why;
  drawChart(r, s);

  const powered = r.power >= 0.8;
  const checks = [
    [!r.srmBad, r.srmBad ? 'Users were not split as planned' : 'Users were split as planned', `B got ${pct(r.srm.shareB)} of users. You planned ${s.splitB}%.`],
    [r.holds, r.holds ? 'The difference is larger than chance' : r.nominal ? 'The difference fades once repeated checks are counted' : 'The difference could be chance', `p is ${r.p < 0.001 ? 'under 0.001' : r.p.toFixed(3)}. With ${s.looks} ${s.looks === 1 ? 'check' : 'checks'} it needs to be below ${r.alpha.toFixed(3)}.`],
    [powered, powered ? 'The test was big enough' : 'The test was too small', `It had a ${chance(r.power)} chance of detecting a ${s.lift}% lift. 80% is the usual aim, which takes about ${count(r.needPerArm)} users in each group.`],
  ];
  if (r.holds && r.observed > 0 && !r.srmBad) checks.push([r.fpr <= FPR_LIMIT, r.fpr <= FPR_LIMIT ? 'A false alarm is unlikely' : 'A false alarm is a real risk', `About ${chance(r.fpr)} of wins like this would be false if ${s.success}% of your ideas work. This tool’s limit is ${FPR_LIMIT * 100}%.`]);
  $('checks').replaceChildren(...checks.map(([ok, t, d]) => { const n = el('div'); n.append(icon(ok), el('dt', {}, t), el('dd', {}, d)); return n; }));

  $('risk-block').hidden = r.srmBad || !r.holds || r.observed < 0;
  const rates = [...new Set([10, 20, 33, s.success])].sort((a, b) => a - b);
  const head = el('tr'); head.append(el('th', {}, 'If this many ideas truly work'), el('th', {}, 'Wins that are false'));
  $('risk').replaceChildren(head, ...rates.map((x) => { const tr = el('tr', x === s.success ? { class: 'yours' } : {}); tr.append(el('td', {}, `${x}%${x === s.success ? ' (yours)' : ''}`), el('td', {}, chance(falsePositiveRisk(r.alpha, r.power, x / 100)))); return tr; }));
  readout = [`A/B test readout: ${title}`, claim, why, '', ...checks.map(([ok, t, d]) => `${ok ? 'OK' : 'Problem'}: ${t}. ${d}`), '', `A: ${count(s.cA)} of ${count(s.nA)} users (${pct(r.pA, 2)})`, `B: ${count(s.cB)} of ${count(s.nB)} users (${pct(r.pB, 2)})`].join('\n');
}

let timer;
function toast(m) { $('toast').textContent = m; clearTimeout(timer); timer = setTimeout(() => { $('toast').textContent = ''; }, 4000); }
async function copy(t, done) { try { await navigator.clipboard.writeText(t); toast(done); } catch { toast('Your browser blocked copying. Allow clipboard access and try again.'); } }
const fill = () => KEYS.forEach((k) => { form.elements[k].value = state[k]; });

$('presets').append(...PRESETS.map(([name, p]) => { const b = el('button', { type: 'button' }, name); b.onclick = () => { state = { ...p }; fill(); update(); }; return b; }));
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('input', ({ target: t }) => { state[t.name] = t.value === '' ? NaN : Number(t.value); update(); });
$('copy').onclick = () => copy(readout, 'Readout copied');
$('link').onclick = () => { history.replaceState(null, '', `#${new URLSearchParams(KEYS.map((k) => [k, state[k]]))}`); copy(location.href, 'Link copied. Anyone with it can see these numbers.'); };
let w = innerWidth;
addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; update(); } });
fill(); update();
