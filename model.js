// Second Look: checks on a two-variant conversion test. No DOM code here.
export function phi(x) { return Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI); }

// Upper tail of the standard normal (Numerical Recipes erfc, relative error < 1.2e-7).
export function upper(x) {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.5 * z);
  const e = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? e / 2 : 1 - e / 2;
}
export function zFor(tail) { // inverse of upper(), by bisection
  let a = -10, b = 10;
  for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (upper(m) > tail) a = m; else b = m; }
  return (a + b) / 2;
}

// Pocock per-look significance levels that keep the overall false alarm rate at 5%,
// indexed by total looks (1 = only looked at the end). Assumes evenly spaced looks.
export const LOOK_ALPHA = [null, 0.05, 0.0294, 0.0221, 0.0182, 0.0158, 0.0142, 0.013, 0.012, 0.0112, 0.0106];
export const alphaFor = (looks) => LOOK_ALPHA[Math.min(Math.max(1, Math.round(looks)), 10)];

export const SRM_LIMIT = 0.0005; // Microsoft ExP's published cut-off
export const FPR_LIMIT = 0.2;    // this tool's own choice; see the decision log

export function srm(nA, nB, shareB) {
  const n = nA + nB, eB = n * shareB, eA = n - eB;
  const chi = (nA - eA) ** 2 / eA + (nB - eB) ** 2 / eB;
  return { p: Math.min(1, 2 * upper(Math.sqrt(chi))), shareB: nB / n };
}

export const falsePositiveRisk = (alpha, power, success) => {
  const none = 1 - success;
  return ((alpha / 2) * none) / ((alpha / 2) * none + power * success);
};

// How much a winning result overstates the truth on average, given the true z-shift.
export const exaggeration = (shift, crit) => (shift + phi(crit - shift) / upper(crit - shift)) / shift;

export const usersPerArm = (base, lift) => {
  const b2 = base * (1 + lift);
  return Math.ceil(((1.96 + 0.8416) ** 2 * (base * (1 - base) + b2 * (1 - b2))) / (b2 - base) ** 2);
};

export function review({ nA, cA, nB, cB, splitB, baseline, lift, looks, success }) {
  const pA = cA / nA, pB = cB / nB, diff = pB - pA;
  const pool = (cA + cB) / (nA + nB);
  const sePool = Math.sqrt(pool * (1 - pool) * (1 / nA + 1 / nB));
  const z = sePool > 0 ? diff / sePool : 0;
  const p = Math.min(1, 2 * upper(Math.abs(z)));
  const alpha = alphaFor(looks), crit = zFor(alpha / 2);

  // Range for relative lift, on the log scale so it stays sensible at low rates.
  const seLog = Math.sqrt((1 - pA) / cA + (1 - pB) / cB);
  const mid = Math.log(pB / pA);
  const range = { low: Math.exp(mid - crit * seLog) - 1, high: Math.exp(mid + crit * seLog) - 1 };

  // Power uses the planned effect, never the observed one.
  const b2 = baseline * (1 + lift);
  const shift = (b2 - baseline) / Math.sqrt((baseline * (1 - baseline)) / nA + (b2 * (1 - b2)) / nB);
  const power = upper(crit - shift);
  const split = srm(nA, nB, splitB);
  const r = {
    pA, pB, observed: pB / pA - 1, z, p, alpha, crit, range, power,
    srm: split, srmBad: split.p < SRM_LIMIT,
    fpr: falsePositiveRisk(alpha, power, success),
    exaggeration: exaggeration(shift, crit),
    needPerArm: usersPerArm(baseline, lift),
    nominal: p < 0.05, holds: p < alpha,
  };
  if (r.srmBad) r.verdict = 'broken';
  else if (r.holds && diff < 0) r.verdict = 'harm';
  else if (r.holds) r.verdict = r.fpr > FPR_LIMIT ? 'replicate' : 'ship';
  else if (r.nominal) r.verdict = 'peeked';
  else if (range.high < lift) r.verdict = 'ruled-out';
  else r.verdict = 'unclear';
  return r;
}

export const FIELDS = ['nA', 'cA', 'nB', 'cB', 'baseline', 'lift', 'splitB', 'looks', 'success'];

// Checks raw form values (percentages as typed). Used by the page and by the server.
// Returns null, or the field to fix and what to do about it.
export function problem(s) {
  const bad = (field, message) => ({ field, message });
  const max = 1e9;
  for (const [n, c, v] of [['nA', 'cA', 'A'], ['nB', 'cB', 'B']]) {
    if (!Number.isInteger(s[n]) || s[n] < 2 || s[n] > max) return bad(n, `Enter how many users saw ${v}, as a whole number.`);
    if (!Number.isInteger(s[c]) || s[c] < 1 || s[c] >= s[n]) return bad(c, `Conversions for ${v} should be at least 1 and fewer than its ${s[n].toLocaleString('en-IN')} users.`);
  }
  if (!(s.baseline > 0 && s.baseline < 100)) return bad('baseline', 'Expected rate for A should be between 0% and 100%.');
  if (!(s.lift > 0 && s.lift <= 10000)) return bad('lift', 'Smallest lift worth having should be above 0%.');
  if (s.baseline * (1 + s.lift / 100) >= 100) return bad('lift', 'That lift would push B past 100%. Use a smaller one.');
  if (!(s.splitB >= 1 && s.splitB <= 99)) return bad('splitB', 'Users sent to B should be between 1% and 99%.');
  if (!Number.isInteger(s.looks) || s.looks < 1 || s.looks > 10) return bad('looks', 'Enter 1 to 10 checks. If you checked more often, use 10.');
  if (!(s.success >= 1 && s.success <= 90)) return bad('success', 'Share of ideas that work should be between 1% and 90%.');
  return null;
}

export const reviewForm = (s) => review({ ...s, splitB: s.splitB / 100, baseline: s.baseline / 100, lift: s.lift / 100, success: s.success / 100 });

// Reads numbers pasted from a dashboard or sheet: users and conversions for A, then B.
// Ignores percentages and thousands separators.
export function parsePaste(text) {
  const clean = text.replace(/[-+]?\d[\d.,]*\s*%/g, ' ').replace(/(\d)[,\u00a0\u202f](?=\d)/g, '$1');
  const nums = (clean.match(/(?<![\w.])\d+(?![\w.]*[a-z\d])/gi) ?? []).map(Number).filter((n) => n >= 1);
  if (nums.length !== 4) return null;
  const pair = (x, y) => (x > y ? [x, y] : [y, x]);
  const [nA, cA] = pair(nums[0], nums[1]), [nB, cB] = pair(nums[2], nums[3]);
  return nA > cA && nB > cB ? { nA, cA, nB, cB } : null;
}

// Did the check disagree with what the person was about to do?
export const changedMind = (before, verdict) => (before === 'ship' && verdict !== 'ship') || (before === 'drop' && ['ship', 'replicate', 'unclear', 'broken', 'peeked'].includes(verdict));
