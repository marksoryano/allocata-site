/*
 * Economic comparison engine.
 *
 * Compares scenarios over a COMMON analysis period using real (inflation-
 * adjusted) present values:
 *   - capital cost at year 0, then a replacement cycle whenever the current
 *     asset reaches the end of its service life (future replacement cycles)
 *   - annual energy and maintenance costs, with an optional real energy
 *     price escalation, counted at the end of each year
 *   - residual value: the unused share of the last capital outlay
 *     (straight-line over its life) credited at the end of the period
 *   - discounting at a real discount rate
 *
 * A scenario is:
 *   { capital0, life0, capitalNext, lifeNext,
 *     energyBefore, energyAfter, maintBefore, maintAfter }
 * "Before" applies until the first replacement (year life0); "After" from
 * then on. For "replace now", before and after are the new windows.
 */

export function clamp(v, lo, hi, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

/**
 * Simulate one scenario. Returns cumulative present value by year
 * (index 0 = upfront) plus a breakdown.
 */
export function simulate(s, opts) {
  const N = Math.round(clamp(opts.period, 1, 60, 30));
  const r = clamp(opts.discount, 0, 0.2, 0.03);
  const esc = clamp(opts.escalation, -0.05, 0.1, 0);
  const df = t => 1 / Math.pow(1 + r, t);

  const life0 = Math.max(1, s.life0), lifeNext = Math.max(1, s.lifeNext);
  // Capital outlays: [time, cost, life]
  const outlays = [[0, s.capital0, life0]];
  for (let t = life0; t < N; t += lifeNext) outlays.push([t, s.capitalNext, lifeNext]);
  const firstReplacement = outlays.length > 1 ? outlays[1][0] : null;

  const cumulative = new Array(N + 1).fill(0);
  let capitalPV = 0, energyPV = 0, maintPV = 0;
  const capitalAt = new Map();
  for (const [t, c] of outlays) capitalAt.set(t, (capitalAt.get(t) || 0) + c);

  let running = 0;
  for (let t = 0; t <= N; t++) {
    if (capitalAt.has(t) && t < N) { const pv = capitalAt.get(t) * df(t); capitalPV += pv; running += pv; }
    if (t >= 1) {
      const before = firstReplacement == null || t <= firstReplacement;
      const energy = (before ? s.energyBefore : s.energyAfter) * Math.pow(1 + esc, t - 1);
      const maint = before ? s.maintBefore : s.maintAfter;
      const ePV = (energy || 0) * df(t), mPV = (maint || 0) * df(t);
      energyPV += ePV; maintPV += mPV; running += ePV + mPV;
    }
    cumulative[t] = running;
  }

  // Residual value of the last outlay still in service at year N.
  const [tLast, cLast, lLast] = outlays[outlays.length - 1];
  const remaining = Math.max(0, tLast + lLast - N);
  const residual = lLast > 0 ? cLast * (remaining / lLast) : 0;
  const residualPV = residual * df(N);
  cumulative[N] -= residualPV;

  return {
    cumulative,
    total: cumulative[N],
    capitalPV, energyPV, maintPV, residualPV,
    replacementYears: outlays.slice(1).map(o => o[0])
  };
}

/** Year at which line b first becomes cheaper than line a (cumulative), or null. */
export function crossover(a, b) {
  for (let t = 1; t < a.length; t++) {
    if ((a[t - 1] - b[t - 1]) * (a[t] - b[t]) < 0 || (a[t - 1] !== b[t - 1] && a[t] === b[t])) return t;
  }
  return null;
}
