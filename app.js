import { FIELDS, FPR_LIMIT, parsePaste, phi, problem, reviewForm } from './model.js';
import { announce, copy, el, field, mover, remember, svg, toast } from './controls.js';

const plan = { baseline: 10, lift: 10, splitB: 50, looks: 1, success: 20 };
const SAMPLES = [
  ['Checked every day', { ...plan, nA: 16000, cA: 1600, nB: 16000, cB: 1715, looks: 8 }],
  ['Uneven split', { ...plan, nA: 20000, cA: 2000, nB: 18900, cB: 2120 }],
  ['Tiny test, big win', { ...plan, nA: 1500, cA: 150, nB: 1500, cB: 190, success: 10 }],
  ['Solid win', { ...plan, nA: 20000, cA: 2000, nB: 20000, cB: 2240 }],
  ['No real change', { ...plan, nA: 40000, cA: 4000, nB: 40000, cB: 4010 }],
];
const COLOURS = { ship: '#007a50', replicate: '#7a1fc7', peeked: '#bd3c00', broken: '#c4123c', harm: '#c4123c', 'ruled-out': '#0a5fae', unclear: '#2a1fd1' };
const TITLES = { ship: 'Ship it, but expect less', replicate: 'Run it again before you ship', peeked: 'This isn’t a win yet', broken: 'Don’t use this result', harm: 'Don’t ship B', 'ruled-out': 'Drop it and move on', unclear: 'This test can’t tell you' };
const $ = (id) => document.getElementById(id);
const signed = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`;
const count = (n) => Math.round(n).toLocaleString('en-IN');
const chance = (x) => (x > 0.99 ? 'over 99%' : x < 0.01 ? 'under 1%' : `${Math.round(x * 100)}%`);
const same = (a, b) => FIELDS.every((k) => a[k] === b[k]);

let form = { ...SAMPLES[0][1] }, own = null, more = 1, token = null, work = null, view = null;

/* ---------- reading a result ---------- */
function why(r, s) {
  const need = `A full-size test needs about ${count(r.needPerArm)} users in each group.`;
  return {
    broken: `B got ${(r.srm.shareB * 100).toFixed(1)}% of users instead of ${s.splitB}%. A gap that size is almost never chance, so something is adding or losing users. Find the cause before reading any numbers.`,
    harm: `B did worse than A, and the gap is too large to be chance. The real change is likely between ${signed(r.range.low)} and ${signed(r.range.high)}.`,
    replicate: `It counts as a win, but tests this small produce a lot of false ones. Around ${chance(r.fpr)} of wins like this would be false alarms. ${need}`,
    ship: `The result holds up. The real lift is likely between ${signed(r.range.low)} and ${signed(r.range.high)}.${r.exaggeration > 1.03 ? ` Wins from a test this size overstate the lift by about ${Math.round((r.exaggeration - 1) * 100)}% on average, if the true lift is the one you planned for.` : ''}`,
    peeked: `You checked ${s.looks} times, and each check is another chance to be fooled. After allowing for that, the result needs p below ${r.alpha.toFixed(3)}, and it has ${r.p.toFixed(3)}. Rerun it with a fixed end date.`,
    'ruled-out': `The test was big enough. A lift of ${s.lift}% or more is unlikely, because the range tops out at ${signed(r.range.high)}.`,
    unclear: `The real change could be anywhere from ${signed(r.range.low)} to ${signed(r.range.high)}. ${need}`,
  }[r.verdict];
}
const pText = (p) => (p < 0.001 ? 'under 0.001' : p.toFixed(3));
const claimOf = (r) => `The dashboard says B ${r.observed >= 0 ? 'beat' : 'trailed'} A by ${Math.abs(r.observed * 100).toFixed(1)}% (p ${r.p < 0.001 ? pText(r.p) : `= ${pText(r.p)}`}).`;
function checksOf(r, s) {
  const big = r.power >= 0.8, win = r.observed > 0;
  return [
    [!r.srmBad, r.srmBad ? 'Users were not split as planned' : 'Users were split as planned', `B got ${(r.srm.shareB * 100).toFixed(1)}%. You planned ${s.splitB}%.`],
    [r.holds, r.holds ? 'The difference is larger than chance' : r.nominal ? 'The difference fades once repeated checks count' : 'The difference could be chance', `p is ${pText(r.p)}. With ${s.looks} ${s.looks === 1 ? 'check' : 'checks'} it needs to be below ${r.alpha.toFixed(3)}.`],
    [big, big ? 'The test was big enough' : 'The test was too small', `It had a ${chance(r.power)} chance of spotting a ${s.lift}% lift. Aim for 80%, about ${count(r.needPerArm)} users in each group.`],
    [r.fpr <= FPR_LIMIT, r.fpr <= FPR_LIMIT ? 'False wins are uncommon here' : 'False wins are common here', `${win && r.holds ? 'Of wins like this' : 'If this test did show a win'}, about ${chance(r.fpr)} would be false. The limit used here is ${FPR_LIMIT * 100}%.`],
  ];
}

/* ---------- curve of where the real lift could be ---------- */
const W = 1176, H = 236, BASE = 176;
let axis = null, curveInfo = {};
const moveCurve = mover(([mid, spread, seen, wanted, lo, hi]) => {
  const x = (v) => ((v - lo) / (hi - lo)) * W, narrow = innerWidth < 640;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': curveInfo.label ?? '' });
  const at = (v) => phi((v - mid) / spread) / phi(0) * 146;
  const zone = (from, to, fill, opacity) => {
    const a = Math.max(lo, from), b = Math.min(hi, to); if (b <= a) return;
    const pts = Array.from({ length: 61 }, (_, i) => { const v = a + ((b - a) * i) / 60; return `${x(v).toFixed(1)},${(BASE - at(v)).toFixed(1)}`; });
    s.append(svg('polygon', { points: `${x(a)},${BASE} ${pts.join(' ')} ${x(b)},${BASE}`, fill, 'fill-opacity': opacity }));
  };
  zone(lo, 0, '#ffffff', 0.32); zone(0, wanted, '#ffffff', 0.62); zone(wanted, hi, '#ffe14a', 1);
  s.append(svg('line', { x1: 0, x2: W, y1: BASE, y2: BASE, stroke: '#fff', 'stroke-width': 3 }));
  const size = narrow ? 34 : 17;
  const label = (v, y, text, cls = '') => { const half = text.length * size * 0.27; s.append(svg('text', { x: Math.min(W - half, Math.max(half, x(v))), y, 'text-anchor': 'middle', class: cls, style: `font-size:${size}px` }, text)); };
  s.append(svg('line', { x1: x(0), x2: x(0), y1: BASE - 12, y2: BASE + 12, stroke: '#fff', 'stroke-width': 4 }));
  s.append(svg('circle', { cx: x(seen), cy: BASE, r: narrow ? 17 : 11, fill: '#16124a', stroke: '#fff', 'stroke-width': 4 }));
  if (narrow) { label(seen, BASE + 52, `Seen ${signed(seen)}`, 'strong'); } else {
    const gap = (x(wanted) - x(0));
    label(0, BASE + 32, 'No change'); if (gap > 150) label(wanted, BASE + 32, `Lift you wanted, ${signed(wanted)}`);
    label(seen, BASE + 54, `Observed ${signed(seen)}`, 'strong');
  }
  $('curve').replaceChildren(s);
});
function drawCurve(r, s) {
  const wanted = s.lift / 100, spread = (r.range.high - r.range.low) / (2 * r.crit), mid = (r.range.high + r.range.low) / 2;
  const lo = Math.min(-0.04, mid - 3.4 * spread), hi = Math.max(wanted * 1.25, mid + 3.4 * spread);
  // Hold the axis still while small changes are made, so movement means the result moved.
  if (!axis || lo < axis[0] || hi > axis[1] || hi - lo < (axis[1] - axis[0]) * 0.45) axis = [lo * (lo < 0 ? 1.15 : 1), hi * 1.12];
  curveInfo = { label: `The real lift is likely between ${signed(r.range.low)} and ${signed(r.range.high)}. Observed ${signed(r.observed)}. You wanted ${signed(wanted)}.` };
  moveCurve([mid, spread, r.observed, wanted, ...axis]);
}

/* ---------- 1,000 ideas ---------- */
const CELLS = [['Real wins it finds', '#00a873'], ['Real wins it misses', '#ff9f1c'], ['False wins', '#e0194f'], ['No effect, correctly not a win', '#d5d1f5']];
let cells = [];
const moveMosaic = mover((v) => {
  const c = $('mosaic'), cols = innerWidth < 640 ? 40 : 50, rows = 1000 / cols, box = c.clientWidth || 600, dpr = devicePixelRatio || 1, size = box / cols;
  c.width = box * dpr; c.height = size * rows * dpr; c.style.height = `${size * rows}px`;
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const ends = [v[0], v[0] + v[1], v[0] + v[1] + v[2]].map(Math.round);
  for (let i = 0; i < 1000; i++) { g.fillStyle = CELLS[i < ends[0] ? 0 : i < ends[1] ? 1 : i < ends[2] ? 2 : 3][1]; g.beginPath(); g.roundRect(Math.floor(i / rows) * size + 1, (i % rows) * size + 1, size - 2, size - 2, size / 5); g.fill(); }
});
function drawMosaic(r, s) {
  const works = s.success * 10, found = Math.round(works * r.power), missed = Math.round(works - found), fake = Math.round((1000 - works) * (r.alpha / 2));
  cells = [found, missed, fake, 1000 - found - missed - fake]; moveMosaic(cells);
  $('mosaic').setAttribute('aria-label', CELLS.map(([n], i) => `${n}: ${cells[i]}`).join('. '));
  $('mosaic-text').textContent = `If ${s.success}% of ideas truly work, tests this size would show ${found + fake} wins, and ${fake} of them would be false.`;
  $('mosaic-key').replaceChildren(...CELLS.map(([n, c], i) => el('li', { style: `--c:${c}` }, el('b', {}, String(cells[i])), n)));
}

/* ---------- form ---------- */
const fields = {};
const make = (key, o) => { fields[key] = field({ ...o, onInput: (v) => { form[key] = v; edited(); } }); return fields[key].node; };
$('arms').append(...[['A', 'current', ''], ['B', 'new', 'b']].map(([v, d, c]) => el('div', { class: `arm ${c}`, role: 'group', 'aria-label': `Version ${v}` }, el('b', {}, `${v}, ${d}`), make(`n${v}`, { label: 'Users', min: 2, slider: false }), make(`c${v}`, { label: 'Converted', min: 1, slider: false }), el('span', { class: 'rate', id: `rate${v}` }))));
$('planned').append(
  make('lift', { label: 'Smallest lift worth having, %', min: 1, max: 40 }),
  make('looks', { label: 'Times you checked for a winner', min: 1, max: 10 }),
  make('success', { label: 'Share of your ideas that truly work, %', min: 1, max: 60, hint: 'Not sure? Kohavi’s published figures run from 8% at Airbnb Search to 33% at Microsoft.' }),
  make('baseline', { label: 'Conversion rate you expected for A, %', min: 0, slider: false }),
  make('splitB', { label: 'Users you meant to send to B, %', min: 1, slider: false }));
const moreField = field({ label: 'Times as many users', min: 1, max: 10, step: 0.5, onInput: (v) => { more = v >= 1 ? Math.min(v, 1000) : 1; render(); } });
$('more').append(moreField.node); moreField.set(1);
$('samples').append(...SAMPLES.map(([name, s]) => el('button', { type: 'button', onclick: () => load(s) }, name)));

function edited() { if (own) own.saved = false; if (location.hash.startsWith('#t=')) history.replaceState(null, '', location.pathname); render(); }
function load(s, mine = null) { form = { ...s }; own = mine; more = 1; moreField.set(1); axis = null; for (const k of FIELDS) fields[k].set(form[k]); render(); }

function render() {
  const wrong = problem(form);
  for (const k of FIELDS) fields[k].error(wrong?.field === k ? wrong.message : null);
  SAMPLES.forEach(([, s], i) => $('samples').children[i].setAttribute('aria-pressed', !own && same(s, form)));
  for (const b of ['save', 'copy', 'link']) $(b).disabled = !!wrong;
  for (const v of ['A', 'B']) $(`rate${v}`).textContent = form[`c${v}`] < form[`n${v}`] ? `${((form[`c${v}`] / form[`n${v}`]) * 100).toFixed(2)}% converted` : '';
  if (wrong) { $('context').textContent = 'Showing your last complete numbers. Fix the marked field to update.'; return; }
  const r = reviewForm(form); view = { r, s: { ...form } };
  $('stage').dataset.verdict = r.verdict;
  $('context').textContent = own ? own.name : SAMPLES.find(([, s]) => same(s, form)) ? 'Sample test with invented numbers' : 'Your changes to a sample';
  if ($('verdict').textContent !== TITLES[r.verdict]) $('verdict').textContent = TITLES[r.verdict];
  $('claim').textContent = claimOf(r); $('why').textContent = why(r, form); announce(`${TITLES[r.verdict]}. ${why(r, form)}`);
  remember.set('second-look-draft', own && !own.saved ? { form, own } : null); // survives a refresh, on this device only
  $('save').hidden = !own || own.saved;
  drawCurve(r, form); drawMosaic(r, form);
  $('checks').replaceChildren(...checksOf(r, form).map(([ok, t, d]) => {
    const i = svg('svg', { viewBox: '0 0 34 34', role: 'img', 'aria-label': ok ? 'Passed' : 'Problem' });
    i.append(svg('rect', { width: 34, height: 34, rx: 10, fill: ok ? '#007a50' : '#c4123c' }), svg('path', { d: ok ? 'M9 18l6 6 11-13' : 'M17 8v11M17 24v2.4', stroke: '#fff', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' }));
    return el('li', {}, i, el('b', {}, t), el('span', {}, d));
  }));
  // Scale both groups at the same conversion rates to see what more data could settle.
  const f = more, bigger = { ...form }; for (const k of ['nA', 'cA', 'nB', 'cB']) bigger[k] = Math.max(1, Math.round(form[k] * f));
  const m = reviewForm(bigger);
  $('more-text').textContent = f === 1 ? `This test had ${count(form.nA + form.nB)} users. Drag to see what a bigger one could tell you.`
    : r.srmBad ? 'More users won’t fix an uneven split. Find what is adding or losing users first.'
    : `With ${count(bigger.nA + bigger.nB)} users and the same conversion rates, the answer would ${m.verdict === r.verdict ? 'still be' : 'become'} “${TITLES[m.verdict]}”. In a real rerun the rates will move.`;
}
function readout() {
  const { r, s } = view;
  return [`A/B test readout: ${TITLES[r.verdict]}`, ...(own ? [own.name] : []), claimOf(r), why(r, s), '', ...checksOf(r, s).map(([ok, t, d]) => `${ok ? 'OK' : 'Problem'}: ${t}. ${d}`), '', `A: ${count(s.cA)} of ${count(s.nA)} users`, `B: ${count(s.cB)} of ${count(s.nB)} users`].join('\n');
}

/* ---------- dialogs ---------- */
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
function confirmThen(title, text, action, run) { $('su-h').textContent = title; $('su-p').textContent = text; $('su-go').textContent = action; $('su-go').onclick = () => { $('sure').close(); run(); }; $('sure').showModal(); }

const wiz = { step: 1, data: {}, inputs: {} };
const wizField = (key, o) => { const f = field({ ...o, onInput: (v) => { wiz.data[key] = v; f.error(null); } }); wiz.inputs[key] = f; f.set(wiz.data[key]); return f.node; };
function wizard(step) {
  wiz.step = step; wiz.inputs = {}; $('wz-bar').value = step; $('wz-err').textContent = ''; $('wz-back').hidden = step === 1; $('wz-next').hidden = step === 3;
  $('wz-h').textContent = ['', 'What happened?', 'What did you plan?', 'What were you going to do?'][step];
  const body = $('wz-body');
  if (step === 1) {
    const name = el('input', { type: 'text', maxlength: 80, placeholder: 'For example, shorter sign-up form' }); name.value = wiz.data.name ?? ''; name.oninput = () => { wiz.data.name = name.value; };
    const paste = el('textarea', { rows: 2, placeholder: 'A  16000  1600\nB  16000  1715' });
    const said = el('p', { class: 'hint', 'aria-live': 'polite' }, 'Include users and conversions for A, then B. Or type them below.');
    paste.oninput = () => { const p = parsePaste(paste.value); if (!paste.value.trim()) return; if (!p) { said.textContent = 'Four counts are needed: users and conversions for A, then for B. Remove any others.'; return; } Object.assign(wiz.data, p); for (const k in p) { wiz.inputs[k].set(p[k]); wiz.inputs[k].error(null); } said.textContent = 'Got it. Check the four numbers below.'; };
    body.replaceChildren(el('label', {}, 'Name this test', name), el('label', {}, 'Paste from your dashboard or sheet', paste), said,
      ...['A', 'B'].map((v) => el('div', { class: `arm ${v === 'B' ? 'b' : ''}` }, el('b', {}, v === 'A' ? 'A, current' : 'B, new'), wizField(`n${v}`, { label: 'Users', min: 2, slider: false }), wizField(`c${v}`, { label: 'Converted', min: 1, slider: false }))));
  } else if (step === 2) {
    if (!wiz.data.baseline) wiz.data.baseline = Number(((wiz.data.cA / wiz.data.nA) * 100).toFixed(2));
    body.replaceChildren(wizField('lift', { label: 'Smallest lift worth having, %', min: 1, max: 40, hint: 'Relative to A. Going from 10% to 11% is a 10% lift.' }), wizField('looks', { label: 'Times you checked for a winner', min: 1, max: 10, hint: 'Count every time you looked and could have stopped. If you looked daily for a week, that is 7.' }),
      wizField('splitB', { label: 'Users you meant to send to B, %', min: 1, max: 99 }), wizField('baseline', { label: 'Conversion rate you expected for A, %', min: 0, slider: false, hint: 'Filled in from A’s result. Change it if you planned with another number.' }), wizField('success', { label: 'Share of your ideas that truly work, %', min: 1, max: 60, hint: 'A guess is fine. 10% to 33% is common in published figures.' }));
  } else {
    body.replaceChildren(el('p', {}, 'Answer before you see the result, so you can tell whether the check changed anything.'), el('div', { class: 'choices' }, ...[['ship', 'Ship B'], ['drop', 'Drop B'], ['unsure', 'I hadn’t decided']].map(([v, t]) => el('button', { type: 'button', onclick: () => { wiz.data.before = v; $('wizard').close(); finish(); } }, t))));
  }
  body.querySelector('input, button')?.focus();
}
function finish() {
  const { name, before, ...nums } = wiz.data;
  show('check'); load(Object.fromEntries(FIELDS.map((k) => [k, nums[k]])), { name: name?.trim() || 'My test', before, saved: false });
  scrollTo({ top: 0 }); $('save').focus({ preventScroll: true });
}
$('wizard').querySelector('form').addEventListener('submit', (e) => {
  e.preventDefault(); if (wiz.step === 3) return;
  // On step 1 only the counts matter, so fill the rest with safe values for the check.
  const w = problem(wiz.step === 1 ? { ...plan, ...Object.fromEntries(['nA', 'cA', 'nB', 'cB'].map((k) => [k, wiz.data[k]])) } : wiz.data);
  if (w) { const f = wiz.inputs[w.field]; if (f) { f.error(w.message); f.input.focus(); } else $('wz-err').textContent = w.message; return; }
  wizard(wiz.step + 1);
});
$('wz-back').onclick = () => wizard(wiz.step - 1);
function startOwn() { wiz.data = { lift: 10, looks: 1, splitB: 50, success: 20 }; $('wizard').showModal(); wizard(1); }

/* ---------- saved tests ---------- */
async function api(method, body) {
  let r; try { r = await fetch('/api/workspace', { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new Error('You seem to be offline. Your numbers are still here, so try again when you’re connected.'); }
  const data = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(data.error ?? 'Saving is not working right now. Try again in a minute.'), { status: r.status }); return data;
}
const privateLink = () => `${location.origin}/#w=${token}`;
const testBody = () => ({ name: own.name, before: own.before, inputs: Object.fromEntries(FIELDS.map((k) => [k, form[k]])) });
function setWork(w) { work = w; $('count').textContent = w?.tests.length ? `(${w.tests.length})` : ''; if (!$('mine').hidden) drawMine(); }
async function busy(button, run) { button.disabled = true; try { await run(); } catch (e) { toast(e.message); } finally { button.disabled = false; } }

$('save').onclick = () => { if (!token) { $('join-err').textContent = ''; $('join').showModal(); return; } busy($('save'), async () => { setWork((await api('POST', { action: 'save', test: testBody() })).workspace); own.saved = true; render(); toast('Saved to My tests'); }); };
$('join-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target.elements, err = (m, n) => { $('join-err').textContent = m; n?.focus(); };
  if (!f.nickname.value.trim()) return err('Enter a nickname.', f.nickname); if (!f.role.value) return err('Choose what you do.', f.role);
  if (!f.consent.checked || !f.adult.checked) return err('Tick the first two boxes to save your tests.', f.consent.checked ? f.adult : f.consent);
  if (f.contact.value.trim() && !f.contactOk.checked) return err('Tick the last box to be contacted, or clear your email or LinkedIn.', f.contactOk);
  $('join-go').disabled = true;
  try {
    const d = await api('POST', { action: 'create', nickname: f.nickname.value, role: f.role.value, contact: f.contact.value, website: f.website.value, contactOk: f.contactOk.checked, study: f.study.checked, consent: true, adult: true, test: testBody() });
    token = d.token; remember.set('second-look', { token }); own.saved = true; setWork(d.workspace); render(); $('join').close(); e.target.reset();
    $('keep-link').value = privateLink(); $('keep').showModal();
  } catch (x) { err(x.message); } finally { $('join-go').disabled = false; }
});
$('keep-copy').onclick = async () => { $('keep-link').select(); await copy(privateLink(), 'Private link copied'); };

function drawMine() {
  const list = $('mine-list'), tools = $('mine-tools');
  if (!work) {
    $('mine-h').textContent = 'My tests'; $('mine-sub').textContent = 'Check a test of your own, then save it. You’ll be able to log what you did and see how often a second look changed your mind.';
    list.replaceChildren(el('button', { type: 'button', class: 'ink', onclick: startOwn }, 'Check my own test')); tools.replaceChildren(); return;
  }
  const changed = work.tests.filter((t) => t.changed).length;
  $('mine-h').textContent = `${work.nickname}’s tests`;
  $('mine-sub').textContent = work.tests.length ? `${work.tests.length} checked. The answer went against your first plan ${changed === 1 ? 'once' : `${changed} times`}.` : 'Nothing saved yet.';
  const planned = { ship: 'You were going to ship it.', drop: 'You were going to drop it.', unsure: 'You hadn’t decided.' };
  list.replaceChildren(...work.tests.map((t) => {
    const outcome = el('select', { 'aria-label': `What happened with ${t.name}`, onchange: (e) => busy(e.target, async () => { setWork((await api('POST', { action: 'outcome', id: t.id, outcome: e.target.value })).workspace); toast('Outcome saved'); }) }, ...[['', 'What did you do?'], ['shipped', 'Shipped B'], ['reran', 'Ran it again'], ['dropped', 'Dropped B'], ['waiting', 'Still deciding']].map(([v, n]) => el('option', { value: v, disabled: !v }, n)));
    outcome.value = t.outcome ?? '';
    return el('article', { class: 'test', style: `--c:${COLOURS[t.verdict]}` }, el('div', {}, el('h2', {}, t.name), el('p', { class: 'v' }, TITLES[t.verdict]), el('p', { class: 'hint' }, `${planned[t.before]} Checked ${new Date(t.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.`)),
      el('div', { class: 'do' }, outcome, el('button', { type: 'button', onclick: () => { show('check'); load(t.inputs, { name: t.name, before: t.before, saved: true }); scrollTo({ top: 0 }); } }, 'Open'),
        el('button', { type: 'button', 'aria-label': `Delete ${t.name}`, onclick: () => confirmThen('Delete this test?', `“${t.name}” will be removed for good.`, 'Delete test', async () => { try { setWork((await api('POST', { action: 'remove', id: t.id })).workspace); toast('Test deleted'); } catch (e) { toast(e.message); } }) }, 'Delete')));
  }), el('button', { type: 'button', class: 'ink', onclick: startOwn }, 'Check another test'));

  const text = el('textarea', { rows: 3, maxlength: 1000, 'aria-label': 'Anything confusing or missing?', placeholder: 'What did you expect that wasn’t here?' });
  const send = el('form', { class: 'panel' }, el('h2', {}, 'Was it useful for your last test?'), el('fieldset', { class: 'radios' }, ...[['yes', 'Yes'], ['partly', 'Partly'], ['no', 'No']].map(([v, n]) => el('label', {}, el('input', { type: 'radio', name: 'useful', value: v }), el('span', {}, n)))), el('label', {}, 'Anything confusing or missing?', text), el('div', { class: 'dlg-end' }, el('button', { class: 'ink' }, 'Send feedback')));
  send.addEventListener('submit', (e) => { e.preventDefault(); busy(send.querySelector('button'), async () => { const w = (await api('POST', { action: 'feedback', useful: new FormData(send).get('useful'), text: text.value })).workspace; setWork(w); toast('Feedback sent. Thank you.'); }); });
  tools.replaceChildren(send, el('div', { class: 'panel stack' }, el('h2', {}, 'Your data'), el('p', {}, 'Saved tests are deleted 90 days after your last change.'),
    el('button', { type: 'button', class: 'plain', onclick: () => copy(privateLink(), 'Private link copied') }, 'Copy private link'),
    el('button', { type: 'button', class: 'plain', onclick: () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(work, null, 2)], { type: 'application/json' })), download: 'second-look-my-data.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } }, 'Download my data'),
    el('button', { type: 'button', class: 'plain', onclick: () => confirmThen('Leave this device?', 'Your tests stay saved. You need your private link to open them again.', 'Sign out here', () => { forget(); toast('Signed out on this device'); }) }, 'Sign out on this device'),
    el('button', { type: 'button', class: 'plain', onclick: () => confirmThen('Delete everything?', 'Your nickname, tests, feedback and any contact will be deleted for good. This can’t be undone.', 'Delete everything', async () => { try { await api('DELETE'); forget(); toast('Everything was deleted'); } catch (e) { toast(e.message); } }) }, 'Delete everything')));
}
function forget() { token = null; remember.set('second-look', null); setWork(null); drawMine(); if (own) own.saved = false; render(); }
function show(which) { const mine = which === 'mine'; $('mine').hidden = !mine; $('bench').hidden = $('result').hidden = mine; $('nav-mine').setAttribute('aria-pressed', mine); $('nav-check').setAttribute('aria-pressed', !mine); if (mine) { delete $('stage').dataset.verdict; drawMine(); } else render(); }

$('own').onclick = startOwn; $('nav-check').onclick = () => show('check'); $('nav-mine').onclick = () => show('mine');
$('copy').onclick = () => copy(readout(), 'Readout copied');
$('link').onclick = () => copy(`${location.origin}/#t=${FIELDS.map((k) => form[k]).join(',')}`, 'Link copied. Anyone with it can see these numbers.');
let width = innerWidth; addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (!$('bench').hidden) render(); } });

/* ---------- start ---------- */
async function start() {
  const h = location.hash, shared = h.startsWith('#t=') ? Object.fromEntries(h.slice(3).split(',').map((v, i) => [FIELDS[i], Number(v)])) : null;
  // The older version of this page used #nA=...&cA=... links.
  const old = h.includes('nA=') ? Object.fromEntries([...new URLSearchParams(h.slice(1))].map(([k, v]) => [k, Number(v)])) : null;
  const given = [shared, old].find((s) => s && !problem(s));
  const draft = remember.get('second-look-draft'), kept = !given && draft?.own && !problem(draft.form ?? {}) ? draft : null;
  load(given ?? kept?.form ?? SAMPLES[0][1], kept?.own ?? null); if (given) $('context').textContent = 'A result someone shared with you';
  const fromLink = /^#w=([\w-]{43})$/.exec(h)?.[1]; token = fromLink ?? remember.get('second-look')?.token ?? null;
  if (fromLink) history.replaceState(null, '', '/'); // keep the secret out of the address bar and history
  if (!token) return;
  try { setWork((await api('GET')).workspace); remember.set('second-look', { token }); if (fromLink) show('mine'); } catch (e) { if (e.status === 404) { token = null; remember.set('second-look', null); } toast(e.message); }
}
addEventListener('hashchange', () => { if (/^#(w|t)=/.test(location.hash)) location.reload(); });
start();
