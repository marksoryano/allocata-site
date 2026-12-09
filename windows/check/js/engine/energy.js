/*
 * Energy engine: window-related annual HEATING cost.
 *
 * Conduction and air leakage are computed separately and never merged
 * silently:
 *   conduction Btu/yr  = U (Btu/h·ft²·°F) x area (ft²) x HDD (°F·day) x 24
 *   air leakage Btu/yr = 1.08 x CFM x HDD x 24
 *   cost/yr            = Btu / (Btu per billing unit x efficiency) x price
 *
 * Not modelled: cooling, solar heat gain, frame-specific U-factors, wind and
 * stack effects, thermostat setback, and interactions with the rest of the
 * house. Results are only as good as the (currently illustrative) inputs.
 */
import { EXISTING_U, PROPOSED_U, AREA, AIR_LEAKAGE, HEATING, STORM_PANEL_U_FACTOR, SENSIBLE_HEAT_FACTOR } from "../data/energy-data.js";
import { pick } from "../data/meta.js";
import { clampQty } from "./estimate.js";

/** Cost of delivering one Btu of heat for a heating system and price. */
export function costPerBtu(heatingId, price, which = "mid") {
  const h = HEATING[heatingId];
  if (!h || !(price >= 0)) return null;
  const eff = pick(h.efficiency, which === "low" ? "high" : which === "high" ? "low" : "mid");
  return price / (h.btuPerUnit * eff);
}

export function conductionBtu(u, area, hdd) { return u * area * hdd * 24; }
export function leakageBtu(cfm, hdd) { return SENSIBLE_HEAT_FACTOR * cfm * hdd * 24; }

/**
 * Annual heating cost attributable to the windows for one scenario state.
 *
 * state: "existing" | "repaired" | "proposed"
 * ctx: { hdd, heatingId, price, outcome, affectedShare } (affectedShare 0..1:
 *      the fraction of windows the repair applies to)
 * which: "low" | "mid" | "high"
 *
 * Returns { conduction, leakage, missing: [...] } where a component is null
 * when the information needed for it is missing.
 */
export function annualHeatCost(groups, state, ctx, which = "mid") {
  const missing = [];
  const cpb = costPerBtu(ctx.heatingId, ctx.price, which);
  if (cpb == null || !(ctx.hdd >= 0)) return { conduction: null, leakage: null, missing: ["Heating system and energy price"] };
  const share = Math.min(1, Math.max(0, ctx.affectedShare || 0));
  const outcome = ctx.outcome || {};

  let cond = 0, condOk = true, leak = 0, leakOk = true;
  for (const g of groups) {
    const qty = clampQty(g.qty);
    const area = AREA[g.proposed.size];
    if (!area) { condOk = false; continue; }
    const a = pick(area, which);

    // Conduction
    let u;
    if (state === "proposed") {
      const e = PROPOSED_U[g.proposed.glass];
      u = e ? pick(e, which) : null;
    } else {
      const e = EXISTING_U[g.existing.glass];
      u = e ? pick(e, which) : null;
      if (u != null && state === "repaired" && outcome.addsStormPanel) {
        const f = pick(STORM_PANEL_U_FACTOR, which);
        u = u * (1 - share) + u * f * share;
      }
    }
    if (u == null) condOk = false; else cond += qty * conductionBtu(u, a, ctx.hdd);

    // Air leakage
    let level = state === "proposed" ? "tight" : g.existing.leakage;
    let cfm = AIR_LEAKAGE[level] ? pick(AIR_LEAKAGE[level], which) : null;
    if (cfm != null && state === "repaired" && outcome.reducesAirLeakage) {
      cfm = cfm * (1 - share) + pick(AIR_LEAKAGE.tight, which) * share;
    }
    if (cfm == null) leakOk = false; else leak += qty * leakageBtu(cfm, ctx.hdd);
  }
  if (!condOk) missing.push("Current glass type for every window group");
  if (!leakOk) missing.push("How drafty the current windows are");
  return {
    conduction: condOk ? cond * cpb : null,
    leakage: leakOk ? leak * cpb : null,
    missing
  };
}

/** Sum of the available components, or null if conduction is missing. */
export function heatTotal(r, includeLeakage) {
  if (r.conduction == null) return null;
  return r.conduction + (includeLeakage && r.leakage != null ? r.leakage : 0);
}
