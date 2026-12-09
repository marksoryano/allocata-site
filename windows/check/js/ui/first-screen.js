/*
 * The first screen and the "first answer" feedback, as pure HTML strings.
 * No DOM access here: tools/prerender.mjs uses firstScreenHTML() to put the
 * same markup into index.html so it paints before any script has loaded.
 */
import { PROBLEMS, OUTCOMES } from "../data/problems.js";
import { REPAIR_COSTS } from "../data/repair-costs.js";
import { groupReplacement, roundRange } from "../engine/estimate.js";
import { windowSVG } from "./art.js";

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => "$" + Math.round(n).toLocaleString("en-US");

/** Mark an illustration as decorative (the card text names the problem). */
export const decorative = svg => svg.replace('role="img" aria-label=""', 'aria-hidden="true" focusable="false"');

/** Illustration settings per problem card. */
export const CARD_ART = {
  foggy_glass: { style: "double_hung", frame: "vinyl", size: "large" },
  cold_drafts: { style: "casement", frame: "wood", size: "large" },
  water_leaks: { style: "sliding", frame: "vinyl", size: "standard" },
  damaged_frames: { style: "double_hung", frame: "wood", size: "large" },
  hard_to_operate: { style: "double_hung", frame: "vinyl", size: "large" },
  poor_insulation: { style: "picture", frame: "aluminum", glass: "single", size: "standard" }
};

/** Short, symptom-first card titles (plain words a homeowner would use). */
export const CARD_TITLE = {
  foggy_glass: "Foggy glass",
  cold_drafts: "Cold drafts",
  water_leaks: "Leaks",
  damaged_frames: "Rotting frames",
  hard_to_operate: "Hard to open",
  poor_insulation: "Cold rooms"
};

/** Two-line hints that fit a three-column card on a phone. */
export const CARD_HINT = {
  foggy_glass: "Haze or droplets in the glass",
  cold_drafts: "Moving air or a chill nearby",
  water_leaks: "Water inside after rain",
  damaged_frames: "Soft, cracked or peeling",
  hard_to_operate: "Sticks, jams or won't lock",
  poor_insulation: "Chilly near windows, high bills"
};

/**
 * One educational sentence shown the moment a problem is chosen. General
 * statements only, consistent with the outcomes in data/problems.js.
 */
export const PROBLEM_TEASE = {
  foggy_glass: "Fog trapped between the panes usually means the seal has failed. Often the glass unit can be replaced without replacing the whole window.",
  cold_drafts: "Drafts often come from worn weatherstripping or a sash that no longer closes tightly. Those are usually repairable.",
  water_leaks: "Water can come through the window or the wall around it. Finding the source comes before choosing a fix.",
  damaged_frames: "Rot in a small area can often be repaired. Damage that has spread is where replacement starts to make sense.",
  hard_to_operate: "Sticking windows often need a cleaned track, new balances or new hardware, which is usually a smaller job.",
  poor_insulation: "Older single-pane glass loses far more heat than modern glass. Storm panels and new windows are the usual options."
};

/** Repair range across this problem's possible repairs, per affected window. */
export function problemPeek(problemId) {
  const p = PROBLEMS.find(x => x.id === problemId);
  const keys = [...new Set(p.rules.map(r => OUTCOMES[r.outcome]?.repairKey).filter(k => k && k !== "no_window_work"))];
  let repair = null;
  if (keys.length) {
    const low = Math.min(...keys.map(k => REPAIR_COSTS[k].low)), high = Math.max(...keys.map(k => REPAIR_COSTS[k].high));
    repair = roundRange(low, high);
  }
  const g = groupReplacement({ qty: 1, proposed: { style: "double_hung", size: "standard", frame: "vinyl", glass: "double_lowe", install: "insert" }, existing: {} });
  const replace = roundRange(g.low, g.high);
  return { repair, replace };
}
export const rangeText = r => (r.low === r.high ? money(r.low) : `${money(r.low)}–${money(r.high)}`);

export function firstScreenHTML(selectedId = null) {
  return `<section class="step-problem">
  <div class="hero">
    <h1 tabindex="-1">Repair or replace your windows?</h1>
    <p class="hero-sub">Explore your options, compare estimated costs and make a more informed decision.</p>
  </div>
  <h2 class="pick-label" id="pick-label">What's going on with your windows?</h2>
  <ul class="cards" aria-labelledby="pick-label">${PROBLEMS.map(p => `<li><button type="button" class="pcard${selectedId === p.id ? " selected" : ""}" data-action="pick" data-id="${p.id}" aria-pressed="${selectedId === p.id}">
    <span class="pcard-art">${decorative(windowSVG({ ...CARD_ART[p.id], problem: p.id, label: "" }))}</span>
    <span class="pcard-title">${esc(CARD_TITLE[p.id])}</span>
    <span class="pcard-hint">${esc(CARD_HINT[p.id] || p.hint)}</span>
  </button></li>`).join("")}</ul>
  <ol class="how" aria-label="How it works">
    <li><span>1</span>Tap your problem</li>
    <li><span>2</span>Answer a couple of quick questions</li>
    <li><span>3</span>Compare repair and replacement costs</li>
  </ol>
  <p class="fine">No sign-up, and no personal details asked. An independent, educational tool by Allocata Media, an advertising platform, not a contractor. <a href="/windows/">Read our window replacement guide</a></p>
</section>`;
}
