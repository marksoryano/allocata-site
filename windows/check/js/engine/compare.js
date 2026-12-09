/*
 * Repair-vs-replace comparison. Combines the estimate, energy and economics
 * engines for:
 *   - rangeComparison(): low/high ranges for the Compare step
 *   - pointScenarios():  single-value scenarios driven by the simulator
 *
 * "Low" and "high" are bounding cases built from the low and high ends of
 * every input (low cost, long life, low energy vs the opposite). They show
 * the spread of the illustrative inputs; they are not statistical intervals.
 */
import { projectReplacement, repairEstimate, totalWindows, clampQty, affectedRange } from "./estimate.js";
import { annualHeatCost } from "./energy.js";
import { simulate, clamp } from "./economics.js";
import { NEW_WINDOW_LIFE, REMAINING_LIFE_AFTER_REPAIR, MAINTENANCE } from "../data/service-life.js";
import { HEATING, CLIMATES } from "../data/energy-data.js";
import { pick } from "../data/meta.js";

export const DEFAULTS = Object.freeze({
  period: 30,        // years: common analysis period (assumption)
  discount: 0.03,    // real discount rate (assumption, user-adjustable)
  escalation: 0,     // real annual energy price change (assumption)
  heatingId: "gas",
  climateId: "moderate"
});

const opposite = w => (w === "low" ? "high" : w === "high" ? "low" : "mid");

function weightedLife(groups, which) {
  const n = totalWindows(groups);
  return groups.reduce((s, g) => s + clampQty(g.qty) * pick(NEW_WINDOW_LIFE[g.proposed.frame], which), 0) / n;
}

/** Annual maintenance; null when the current frame material is unknown. */
function maintenance(groups, state, which) {
  let total = 0;
  for (const g of groups) {
    const frame = state === "proposed" ? g.proposed.frame : g.existing.frame;
    const e = MAINTENANCE[frame];
    if (!e) return null;
    total += clampQty(g.qty) * pick(e, which);
  }
  return total;
}

function affectedShare(state, n) {
  const a = affectedRange(state.answers.affected, n);
  if (!a) return 0;
  return Math.min(1, ((a.low + a.high) / 2) / n);
}

/** Everything both comparisons need, for one bounding case. */
function inputsFor(state, outcome, which, energyCtx) {
  const groups = state.groups;
  const n = totalWindows(groups);
  const rep = projectReplacement(groups);
  const repair = repairEstimate(outcome, state.answers.affected, n);
  const ctx = { ...energyCtx, outcome, affectedShare: affectedShare(state, n) };
  const heat = {
    existing: annualHeatCost(groups, "existing", ctx, which),
    repaired: annualHeatCost(groups, "repaired", ctx, which),
    proposed: annualHeatCost(groups, "proposed", ctx, which)
  };
  return {
    n, rep, repair, heat,
    replaceCost: rep ? pick(rep, which) : null,
    repairCost: repair.status === "ok" ? pick(repair, which) : null,
    newLife: weightedLife(groups, opposite(which)),
    repairLife: pick(REMAINING_LIFE_AFTER_REPAIR, opposite(which)),
    maintExisting: maintenance(groups, "existing", which),
    maintProposed: maintenance(groups, "proposed", which)
  };
}

function energyCtxFromDefaults(which) {
  const h = HEATING[DEFAULTS.heatingId];
  return { heatingId: h.id, price: pick(h.price, which), hdd: pick(CLIMATES[DEFAULTS.climateId], which) };
}

/** Which optional components can be included for this project. */
export function availability(state, outcome) {
  const mid = inputsFor(state, outcome, "mid", energyCtxFromDefaults("mid"));
  const conduction = mid.heat.existing.conduction != null && mid.heat.proposed.conduction != null;
  const leakage = mid.heat.existing.leakage != null && mid.heat.proposed.leakage != null;
  const maint = mid.maintExisting != null && mid.maintProposed != null;
  const missing = [];
  if (!conduction) missing.push("your current glass type, to estimate heating costs");
  if (!leakage) missing.push("how drafty your current windows are, to include air leakage");
  if (!maint) missing.push("your current frame material, to include maintenance");
  return { conduction, leakage, maint, missing, repairStatus: mid.repair.status, repairNeeds: mid.repair.needs || [] };
}

function scenariosFrom(inp, avail, override = {}) {
  const energy = h => (avail.conduction ? h.conduction + (avail.leakage ? h.leakage : 0) : 0);
  const repairCost = override.repairCost !== undefined ? override.repairCost : inp.repairCost;
  const replaceCost = override.replaceCost !== undefined ? override.replaceCost : inp.replaceCost;
  const repairLife = override.repairLife !== undefined ? override.repairLife : inp.repairLife;
  const newLife = override.newLife !== undefined ? override.newLife : inp.newLife;
  const mE = avail.maint ? inp.maintExisting : 0, mP = avail.maint ? inp.maintProposed : 0;
  const replace = {
    capital0: replaceCost, life0: newLife, capitalNext: replaceCost, lifeNext: newLife,
    energyBefore: energy(inp.heat.proposed), energyAfter: energy(inp.heat.proposed),
    maintBefore: mP, maintAfter: mP
  };
  const repair = repairCost == null ? null : {
    capital0: repairCost, life0: repairLife, capitalNext: replaceCost, lifeNext: newLife,
    energyBefore: energy(inp.heat.repaired), energyAfter: energy(inp.heat.proposed),
    maintBefore: mE, maintAfter: mP
  };
  return { repair, replace };
}

/** Energy context for one bound, from a heating system and climate choice. */
function energyCtxFor(which, env) {
  const h = HEATING[env.heatingId] || HEATING[DEFAULTS.heatingId];
  const custom = env.climateId === "custom" && Number.isFinite(env.hdd);
  const hdd = custom ? env.hdd : pick(CLIMATES[env.climateId] || CLIMATES[DEFAULTS.climateId], which);
  return { heatingId: h.id, price: pick(h.price, which), hdd };
}

/**
 * Low/high ranges for the results summary. By default it uses the default
 * heating system, climate, period and discount rate; env can override those
 * (heatingId, climateId, hdd for a custom climate, period, discount,
 * escalation), for example from the assumptions explorer. Energy prices stay
 * a low–high range for the chosen heating system.
 */
export function rangeComparison(state, outcome, env = {}) {
  const avail = availability(state, outcome);
  const e = { ...DEFAULTS };
  for (const [k, v] of Object.entries(env)) if (v !== null && v !== undefined && v !== "" && !(typeof v === "number" && !Number.isFinite(v))) e[k] = v;
  const opts = { period: e.period, discount: e.discount, escalation: e.escalation };
  const cases = {};
  for (const which of ["low", "high"]) {
    const inp = inputsFor(state, outcome, which, energyCtxFor(which, e));
    const sc = scenariosFrom(inp, avail);
    cases[which] = {
      inp,
      repairPV: sc.repair ? simulate(sc.repair, opts).total : null,
      replacePV: sc.replace.capital0 != null ? simulate(sc.replace, opts).total : null
    };
  }
  const L = cases.low.inp, H = cases.high.inp;
  const rng = (a, b) => (a == null || b == null ? null : { low: Math.min(a, b), high: Math.max(a, b) });
  return {
    avail, opts, env: { heatingId: e.heatingId, climateId: e.climateId, hdd: e.hdd },
    repair: {
      upfront: rng(L.repairCost, H.repairCost),
      life: rng(L.repairLife, H.repairLife),
      heatCond: avail.conduction ? rng(L.heat.repaired.conduction, H.heat.repaired.conduction) : null,
      heatLeak: avail.leakage ? rng(L.heat.repaired.leakage, H.heat.repaired.leakage) : null,
      maint: avail.maint ? rng(L.maintExisting, H.maintExisting) : null,
      pv: rng(cases.low.repairPV, cases.high.repairPV)
    },
    replace: {
      upfront: rng(L.replaceCost, H.replaceCost),
      life: rng(L.newLife, H.newLife),
      heatCond: avail.conduction ? rng(L.heat.proposed.conduction, H.heat.proposed.conduction) : null,
      heatLeak: avail.leakage ? rng(L.heat.proposed.leakage, H.heat.proposed.leakage) : null,
      maint: avail.maint ? rng(L.maintProposed, H.maintProposed) : null,
      pv: rng(cases.low.replacePV, cases.high.replacePV)
    },
    current: {
      heatCond: avail.conduction ? rng(L.heat.existing.conduction, H.heat.existing.conduction) : null,
      heatLeak: avail.leakage ? rng(L.heat.existing.leakage, H.heat.existing.leakage) : null
    }
  };
}

/** Default simulator assumptions (mid values). */
export function simulatorDefaults(state, outcome) {
  const inp = inputsFor(state, outcome, "mid", energyCtxFromDefaults("mid"));
  const h = HEATING[DEFAULTS.heatingId];
  return {
    repairCost: inp.repairCost,          // null when not estimable
    replaceCost: inp.replaceCost,
    repairLife: Math.round(inp.repairLife),
    newLife: Math.round(inp.newLife),
    heatingId: h.id,
    price: Math.round(pick(h.price, "mid") * 100) / 100,
    climateId: DEFAULTS.climateId,
    hdd: Math.round(pick(CLIMATES[DEFAULTS.climateId], "mid")),
    period: DEFAULTS.period,
    discount: DEFAULTS.discount,
    escalation: DEFAULTS.escalation
  };
}

/** Sanitize simulator inputs; returns { values, errors }. */
export function sanitizeSim(sim) {
  const errors = {};
  const num = (k, lo, hi, allowNull = false) => {
    const v = sim[k];
    if (allowNull && (v === null || v === "")) return null;
    const n = Number(v);
    if (v === "" || v === null || !Number.isFinite(n)) { errors[k] = "Enter a number"; return null; }
    if (n < lo || n > hi) errors[k] = `Use a value from ${lo} to ${hi}`;
    return clamp(n, lo, hi, lo);
  };
  const values = {
    repairCost: num("repairCost", 0, 2000000, true),
    replaceCost: num("replaceCost", 0, 2000000),
    repairLife: num("repairLife", 1, 50),
    newLife: num("newLife", 5, 80),
    heatingId: HEATING[sim.heatingId] ? sim.heatingId : DEFAULTS.heatingId,
    price: num("price", 0, HEATING[sim.heatingId] ? HEATING[sim.heatingId].priceMax : 10),
    hdd: num("hdd", 0, 15000),
    period: num("period", 5, 50),
    discount: num("discount", 0, 0.15),
    escalation: num("escalation", -0.05, 0.1)
  };
  return { values, errors };
}

/** Point scenarios and simulation results for the simulator chart. */
export function pointComparison(state, outcome, sim) {
  const avail = availability(state, outcome);
  const { values: v, errors } = sanitizeSim(sim);
  const ctx = { heatingId: v.heatingId, price: v.price ?? 0, hdd: v.hdd ?? 0 };
  const inp = inputsFor(state, outcome, "mid", ctx);
  const sc = scenariosFrom(inp, avail, {
    repairCost: v.repairCost, replaceCost: v.replaceCost ?? 0,
    repairLife: v.repairLife ?? 1, newLife: v.newLife ?? 5
  });
  const opts = { period: v.period ?? DEFAULTS.period, discount: v.discount ?? DEFAULTS.discount, escalation: v.escalation ?? 0 };
  return {
    avail, errors, values: v, opts,
    repair: sc.repair ? simulate(sc.repair, opts) : null,
    replace: simulate(sc.replace, opts),
    energy: {
      repaired: avail.conduction ? inp.heat.repaired : null,
      proposed: avail.conduction ? inp.heat.proposed : null
    }
  };
}
