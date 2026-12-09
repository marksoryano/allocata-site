/*
 * Cost estimate engine: replacement and repair cost RANGES.
 * Pure functions; no DOM. Results carry the data entries they used so the UI
 * can show whether they are illustrative.
 */
import { BASE_COST, STYLE_FACTOR, FRAME_FACTOR, GLASS_FACTOR, INSTALL_FACTOR } from "../data/replacement-costs.js";
import { REPAIR_COSTS, AFFECTED_COUNTS } from "../data/repair-costs.js";

export const MAX_QTY = 60;

export function clampQty(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 1;
  return Math.min(MAX_QTY, Math.max(1, n));
}

export function totalWindows(groups) {
  return groups.reduce((s, g) => s + clampQty(g.qty), 0);
}

/** Replacement cost range for one window group (proposed spec). */
export function groupReplacement(group) {
  const p = group.proposed;
  const entries = [BASE_COST[p.size], STYLE_FACTOR[p.style], FRAME_FACTOR[p.frame], GLASS_FACTOR[p.glass], INSTALL_FACTOR[p.install]];
  if (entries.some(e => !e)) return null;
  const qty = clampQty(group.qty);
  const per = which => entries.reduce((acc, e) => acc * e[which], 1);
  return { low: qty * per("low"), high: qty * per("high"), perLow: per("low"), perHigh: per("high"), entries };
}

/** Replacement cost range for the whole project. */
export function projectReplacement(groups) {
  let low = 0, high = 0; const entries = [];
  for (const g of groups) {
    const r = groupReplacement(g);
    if (!r) return null;
    low += r.low; high += r.high; entries.push(...r.entries);
  }
  return { low, high, entries };
}

/** Number of affected windows, as a range clamped to the project size. */
export function affectedRange(answerId, total) {
  const a = AFFECTED_COUNTS[answerId];
  if (!a || total < 1) return null;
  const high = Math.min(a.high, total);
  const low = Math.min(a.low, high);
  return { low, high, clamped: a.high !== Infinity && a.high > total || a.low > total, unsure: answerId === "unsure" };
}

/**
 * Repair cost range. Returns:
 *   { status: "ok", low, high, entry, affected }       when estimable
 *   { status: "needs_info", needs: [...] }              when not
 */
export function repairEstimate(outcome, affectedAnswer, total) {
  if (!outcome) return { status: "needs_info", needs: ["A completed problem check"] };
  if (!outcome.repairKey) return { status: "needs_info", needs: outcome.needs || ["An inspection"] };
  const entry = REPAIR_COSTS[outcome.repairKey];
  const affected = affectedRange(affectedAnswer, total);
  if (!entry || !affected) return { status: "needs_info", needs: ["How many windows are affected"] };
  return { status: "ok", low: affected.low * entry.low, high: affected.high * entry.high, entry, affected };
}

/** Round a range outward to avoid false precision ($50 under $1,000, else $100). */
export function roundRange(low, high) {
  const step = v => (v < 1000 ? 50 : 100);
  return { low: Math.floor(low / step(low)) * step(low), high: Math.ceil(high / step(high)) * step(high) };
}
