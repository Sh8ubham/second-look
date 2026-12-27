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
