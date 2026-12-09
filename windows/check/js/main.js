/*
 * Window Check: user interface.
 * State lives in memory only (nothing is stored or sent). Browser back and
 * forward move between steps without losing selections.
 */
import { CONFIG } from "./config.js";
import { PROBLEMS, OUTCOMES, AFFECTED_QUESTION, getProblem, visibleQuestions, assess, prefillFromAnswers } from "./data/problems.js";
import { STYLES, SIZES, FRAMES, GLASS, INSTALLS } from "./data/replacement-costs.js";
import { HEATING, CLIMATES } from "./data/energy-data.js";
import { REPAIR_COSTS } from "./data/repair-costs.js";
import { groupReplacement, projectReplacement, repairEstimate, totalWindows, clampQty, roundRange, MAX_QTY } from "./engine/estimate.js";
import { rangeComparison, simulatorDefaults, pointComparison, availability, sanitizeSim, DEFAULTS } from "./engine/compare.js";
import { crossover } from "./engine/economics.js";
import { windowSVG, styleIcon } from "./ui/art.js";
import { firstScreenHTML, CARD_ART, CARD_TITLE, PROBLEM_TEASE, problemPeek, rangeText } from "./ui/first-screen.js";
import { renderChart, renderTable } from "./ui/chart.js";
import { track, windowsBucket, groupsBucket } from "./analytics.js";

/* ---------------- helpers ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => "$" + Math.round(n).toLocaleString("en-US");
function moneyRange(r) {
  if (!r) return "—";
  const { low, high } = roundRange(r.low, r.high);
  return low === high ? money(low) : `${money(low)}–${money(high)}`;
}
function smallRange(r) {
  if (!r) return "—";
  const st = v => (v < 100 ? 5 : 10);
  const low = Math.floor(r.low / st(r.low)) * st(r.low), high = Math.ceil(r.high / st(r.high)) * st(r.high);
  return low === high ? money(low) : `${money(low)}–${money(high)}`;
}
const yearsRange = r => (r ? (Math.round(r.low) === Math.round(r.high) ? `${Math.round(r.low)} years` : `${Math.round(r.low)}–${Math.round(r.high)} years`) : "—");
const ILL = CONFIG.dataStatus !== "validated" ? `<span class="tag-ill" title="Placeholder value for demonstration, not market data">Illustrative</span>` : "";

const STEPS = [
  { slug: "problem", label: "Problem" },
  { slug: "check", label: "Assessment" },
  { slug: "project", label: "Project" },
  { slug: "results", label: "Results" }
];

const EXISTING_FRAMES = { vinyl: "Vinyl", wood: "Wood", aluminum: "Aluminum", fiberglass: "Fiberglass", unsure: "Not sure" };
const EXISTING_GLASS = { single: "Single pane", double: "Double pane", triple: "Triple pane", unsure: "Not sure" };
const EXISTING_LEAK = { tight: "Not noticeably drafty", some: "Some drafts", very: "Very drafty", unsure: "Not sure" };

/* ---------------- state ---------------- */
let nextId = 1;
function newGroup(qty = 6) {
  return {
    id: nextId++, qty,
    proposed: { style: "double_hung", size: "standard", frame: "vinyl", glass: "double_lowe", install: "insert" },
    existing: { style: "double_hung", frame: "unsure", glass: "unsure", leakage: "unsure" }
  };
}

const state = {
  step: 0, maxStep: 0,
  problemId: null,
  answers: {},
  groups: [newGroup(6)],
  open: new Set(), view: {},
  sim: null, simDirty: false,
  leaning: null,
  exploreOpen: false,
  prefilled: null
};
state.open.add(state.groups[0].id);

const problem = () => getProblem(state.problemId);
const outcome = () => assess(problem(), state.answers);

/* ---------------- navigation ---------------- */
const app = $("#app");

function canEnter(step) {
  if (step <= 0) return true;
  if (!state.problemId) return false;
  if (step >= 2 && !outcome()) return false;
  return step <= state.maxStep + 1;
}

function goTo(step, { push = true, focus = true } = {}) {
  step = Math.max(0, Math.min(STEPS.length - 1, step));
  while (step > 0 && !canEnter(step)) step--;
  const leaving = state.step;
  onLeave(leaving, step);
  state.step = step;
  state.maxStep = Math.max(state.maxStep, step);
  if (push) history.pushState({ step }, "", "#" + STEPS[step].slug);
  else history.replaceState({ step }, "", "#" + STEPS[step].slug);
  render();
  window.scrollTo(0, 0);
  if (focus) { const h = $("h1", app); if (h) h.focus({ preventScroll: true }); }
  onEnter(step);
}

function onLeave(from, to) {
  if (from === 1 && to > 1) {
    const o = outcome();
    if (o) {
      track("assessment_completed", { problem: state.problemId, outcome: o.id }, state.problemId + ":" + o.id);
      applyPrefill();
    }
  }
  if (from === 2 && to > 2) {
    const sig = JSON.stringify(state.groups.map(g => [g.qty, g.proposed, g.existing]));
    track("project_configured", { groups: groupsBucket(state.groups.length), windows: windowsBucket(totalWindows(state.groups)) }, sig);
  }
}

function onEnter(step) {
  if (step === 1) track("assessment_started", { problem: state.problemId }, state.problemId);
  if (step === 3) track("report_viewed", { problem: state.problemId }, "once");
}

window.addEventListener("popstate", e => {
  const step = e.state && Number.isInteger(e.state.step) ? e.state.step : 0;
  goTo(step, { push: false });
});

/** Copy facts from the assessment into "current windows" fields still unknown. */
function applyPrefill() {
  const pre = prefillFromAnswers(problem(), state.answers);
  for (const g of state.groups) for (const [k, v] of Object.entries(pre)) if (g.existing[k] === "unsure") g.existing[k] = v;
}

/* ---------------- rendering ---------------- */
function renderProgress() {
  const ol = $("#progress");
  ol.innerHTML = STEPS.map((s, i) => {
    const cls = i === state.step ? "current" : i <= state.maxStep ? "done" : "";
    const reachable = i !== state.step && i <= state.maxStep && canEnter(i);
    const inner = `<span class="pnum">${i + 1}</span><span class="plabel">${s.label}</span>`;
    return `<li class="${cls}">${reachable ? `<button type="button" data-action="goto" data-step="${i}" aria-label="Go to step ${i + 1}: ${s.label}">${inner}</button>` : `<span${i === state.step ? ' aria-current="step"' : ""}>${inner}</span>`}</li>`;
  }).join("");
  $("#stepcount").textContent = `Step ${state.step + 1} of ${STEPS.length}`;
  $("#steptitle").textContent = STEPS[state.step].label;
  $("#ab-back").hidden = state.step === 0;
  // The first screen is an invitation, not "step 1 of a form".
  document.body.classList.toggle("at-start", state.step === 0);
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isMobile = () => matchMedia("(max-width: 767px)").matches;
// Facebook and Instagram in-app browsers can't print.
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram/i.test(navigator.userAgent);

function render() {
  renderProgress();
  const views = [viewProblem, viewAssess, viewProject, viewResults];
  app.innerHTML = views[state.step]();
  app.dataset.step = STEPS[state.step].slug;
  renderChrome();
  const ex = $("#explore");
  if (ex) {
    ex.addEventListener("toggle", () => { state.exploreOpen = ex.open; if (ex.open) drawSim(); });
    if (ex.open) drawSim();
  }
}

/* ---------- Step 1: problem ---------- */
const viewProblem = () => firstScreenHTML(state.problemId);

/* ---------- Step 2: assessment ---------- */
function questionHTML(q, i, total) {
  const name = "q_" + q.id;
  return `<fieldset class="q${state.answers[q.id] ? " answered" : " open"}">
    <legend><span class="qnum" aria-label="Question ${i + 1} of ${total}">${i + 1}</span>${esc(q.text)}</legend>
    ${q.help ? `<p class="help">${esc(q.help)}</p>` : ""}
    <div class="chips">${q.options.map(o => {
      const id = `${name}_${o.id}`;
      return `<label class="chip" for="${id}"><input type="radio" id="${id}" name="${name}" value="${o.id}" data-q="${q.id}"${state.answers[q.id] === o.id ? " checked" : ""}><span>${esc(o.label)}</span></label>`;
    }).join("")}</div>
  </fieldset>`;
}

const INSPECTION_TEXT = {
  optional: "Often something you can check yourself first.",
  suggested: "A professional inspection is a good idea before paying for work.",
  important: "Have it inspected before deciding between repair and replacement."
};


function inspectIcon(level) {
  const path = level === "important"
    ? `<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.4v.1"/>`
    : level === "suggested"
      ? `<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>`
      : `<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16.5 9.5"/>`;
  return `<svg class="insp-ic insp-${level}" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

function outcomeHTML(o) {
  if (!o) return `<div class="outcome pending"><p>Answer the questions above to see a preliminary explanation.</p></div>`;
  return `<article class="outcome" aria-labelledby="oc-title">
    <p class="badge">Preliminary · educational, not an inspection</p>
    <h2 id="oc-title">${esc(o.title)}</h2>
    <p class="oc-summary">${esc(o.summary)}</p>
    ${o.safety ? `<p class="safety"><strong>Safety:</strong> bedroom windows may be needed as an emergency exit. If one can't be opened easily, treat the repair as a priority.</p>` : ""}
    <p class="inspect">${inspectIcon(o.inspection)}<span><strong>Inspection:</strong> ${esc(INSPECTION_TEXT[o.inspection] || "")} ${esc(o.inspectNote)}</span></p>
    ${o.needs ? `<div class="needs"><strong>To estimate a repair cost, we'd need:</strong><ul>${o.needs.map(n => `<li>${esc(n)}</li>`).join("")}</ul></div>` : ""}
    <details class="oc-more"><summary>${o.causes.length ? "Possible causes and options" : "Options"}</summary>
      <div class="oc-cols">
        ${o.causes.length ? `<div><h3>Possible causes</h3><ul>${o.causes.map(c => `<li>${esc(c)}</li>`).join("")}</ul></div>` : ""}
        <div><h3>${o.scope === "unknown" ? "How to find out" : "Options to discuss with a professional"}</h3><ul class="opts">${o.options.map(c => `<li>${esc(c)}</li>`).join("")}</ul></div>
      </div>
    </details>
  </article>`;
}

function viewAssess() {
  const p = problem();
  const qs = [...visibleQuestions(p, state.answers), AFFECTED_QUESTION];
  const o = outcome();
  // Reveal one question at a time: everything answered so far, plus the next.
  const firstOpen = qs.findIndex(q => !state.answers[q.id]);
  const shown = firstOpen === -1 ? qs : qs.slice(0, firstOpen + 1);
  const peek = problemPeek(p.id);
  return `<section class="step-assess">
  <div class="assess-head">
    <div class="assess-art">${windowSVG({ ...CARD_ART[p.id], problem: p.id, label: p.label + " illustration" })}</div>
    <div><h1 tabindex="-1">${esc(CARD_TITLE[p.id] || p.label)}</h1>
    <button type="button" class="link" data-action="goto" data-step="0">Change</button></div>
  </div>
  <div class="insight">
    <p class="insight-text">${esc(PROBLEM_TEASE[p.id] || p.hint)}</p>
    <dl class="peek">
      <div><dt><span class="key key-repair" aria-hidden="true"></span>Repairs for this</dt><dd>${peek.repair ? `${rangeText(peek.repair)}<small>per window</small>` : `<span class="na">After an inspection</span>`}</dd></div>
      <div><dt><span class="key key-replace" aria-hidden="true"></span>A new window</dt><dd>${rangeText(peek.replace)}<small>each, installed</small></dd></div>
    </dl>
    <p class="peek-note">${ILL} Typical ranges for now. Your answers narrow it down.</p>
  </div>
  <form class="questions" id="questions" onsubmit="return false">${shown.map((q, i) => questionHTML(q, i, qs.length)).join("")}</form>
  <div id="outcome" aria-live="polite">${o ? outcomeHTML(o) : ""}</div>
  <div class="actions">
    <button type="button" class="btn ghost desk-only" data-action="goto" data-step="0">Back</button>
    <button type="button" class="btn primary" data-action="goto" data-step="2"${o ? "" : " disabled"}>${o ? "See costs for my windows" : `Answer ${qs.filter(q => !state.answers[q.id]).length} more to continue`}</button>
  </div>
  ${o ? "" : `<p class="fine center" id="answer-note">Question ${Math.max(1, firstOpen + 1)} of ${qs.length}. "I'm not sure" is always fine.</p>`}
</section>`;
}

/* ---------- Step 3: project ---------- */
function chipGroup(gid, field, view, options, current, { icons = false, cols = 2 } = {}) {
  const name = `g${gid}_${view}_${field}`;
  return `<div class="chips small grid cols-${cols}${icons ? " with-icons" : ""}" role="radiogroup" aria-labelledby="${name}_l">${Object.entries(options).map(([id, o]) => {
    const label = typeof o === "string" ? o : o.label;
    const hint = typeof o === "object" && o.hint ? `<small>${esc(o.hint)}</small>` : "";
    const inputId = `${name}_${id}`;
    return `<label class="chip" for="${inputId}"><input type="radio" id="${inputId}" name="${name}" value="${id}" data-g="${gid}" data-view="${view}" data-field="${field}"${current === id ? " checked" : ""}><span>${icons ? styleIcon(id) : ""}<span class="chip-text">${esc(label)}${hint}</span></span></label>`;
  }).join("")}</div>`;
}

function field(gid, view, fieldName, label, options, current, opts) {
  return `<div class="field"><p class="field-label" id="g${gid}_${view}_${fieldName}_l">${label}</p>${chipGroup(gid, fieldName, view, options, current, opts)}</div>`;
}

function summaryLine(g) {
  const p = g.proposed;
  return `${STYLES[p.style].label} · ${SIZES[p.size].label} · ${FRAMES[p.frame].label} · ${GLASS[p.glass].label}`;
}

function groupHTML(g, i) {
  const open = state.open.has(g.id);
  const view = state.view[g.id] || "proposed";
  const r = groupReplacement(g);
  const art = view === "proposed"
    ? windowSVG({ ...g.proposed, label: `Proposed ${summaryLine(g)}` })
    : windowSVG({ style: g.existing.style, frame: g.existing.frame, glass: g.existing.glass, size: g.proposed.size, label: "Current window" });
  const head = `<header class="g-head">
      <div class="g-title"><h2>Window type ${i + 1}</h2><span class="g-count">${clampQty(g.qty)} window${clampQty(g.qty) === 1 ? "" : "s"}</span></div>
      <div class="g-actions">
        ${open ? "" : `<button type="button" class="btn small ghost" data-action="edit-group" data-g="${g.id}" aria-label="Edit window type ${i + 1}">Edit</button>`}
        <button type="button" class="btn small ghost" data-action="dup-group" data-g="${g.id}" aria-label="Duplicate window type ${i + 1}">Duplicate</button>
        <button type="button" class="btn small ghost" data-action="remove-group" data-g="${g.id}" aria-label="Remove window type ${i + 1}"${state.groups.length === 1 ? " disabled" : ""}>Remove</button>
      </div>
    </header>`;
  if (!open) {
    return `<article class="group collapsed" id="g-${g.id}">${head}
      <div class="g-mini"><div class="g-mini-art">${windowSVG({ ...g.proposed, label: summaryLine(g) })}</div><p>${esc(summaryLine(g))}<br><strong>${moneyRange(r)}</strong> ${ILL}</p></div>
    </article>`;
  }
  return `<article class="group" id="g-${g.id}">${head}
    <div class="g-body">
      <div class="g-visual">
        <div class="g-art">${art}</div>
        <div class="seg" role="group" aria-label="Show">
          <button type="button" data-action="view" data-g="${g.id}" data-view="proposed" aria-pressed="${view === "proposed"}">Replacement</button>
          <button type="button" data-action="view" data-g="${g.id}" data-view="existing" aria-pressed="${view === "existing"}">Current windows</button>
        </div>
      </div>
      <div class="g-controls">
        <div class="field qty-field"><label class="field-label" for="qty-${g.id}">Number of windows</label>
          <div class="stepper">
            <button type="button" data-action="qty" data-g="${g.id}" data-d="-1" aria-label="Fewer windows"${clampQty(g.qty) <= 1 ? " disabled" : ""}>−</button>
            <input id="qty-${g.id}" type="number" inputmode="numeric" min="1" max="${MAX_QTY}" value="${clampQty(g.qty)}" data-g="${g.id}" data-field="qty">
            <button type="button" data-action="qty" data-g="${g.id}" data-d="1" aria-label="More windows"${clampQty(g.qty) >= MAX_QTY ? " disabled" : ""}>+</button>
          </div>
          <p class="field-error" id="qty-err-${g.id}" hidden></p>
        </div>
        ${view === "proposed" ? `
          ${field(g.id, "proposed", "style", "Window style", STYLES, g.proposed.style, { icons: true, cols: 2 })}
          ${field(g.id, "proposed", "size", "Size", SIZES, g.proposed.size, { cols: 3 })}
          ${field(g.id, "proposed", "frame", "Frame material", FRAMES, g.proposed.frame, { cols: 3 })}
          ${field(g.id, "proposed", "glass", "Glass", GLASS, g.proposed.glass, { cols: 3 })}
          ${field(g.id, "proposed", "install", "Installation", INSTALLS, g.proposed.install, { cols: 2 })}
        ` : `
          <p class="note">Your current windows, used for the repair comparison and heating estimates. They share the same opening size.</p>
          ${field(g.id, "existing", "style", "Current style", STYLES, g.existing.style, { icons: true, cols: 2 })}
          ${field(g.id, "existing", "frame", "Current frame", EXISTING_FRAMES, g.existing.frame, { cols: 3 })}
          ${field(g.id, "existing", "glass", "Current glass", EXISTING_GLASS, g.existing.glass, { cols: 2 })}
          ${field(g.id, "existing", "leakage", "How drafty are they?", EXISTING_LEAK, g.existing.leakage, { cols: 2 })}
        `}
      </div>
    </div>
    <footer class="g-foot"><span>Replacement estimate for this type</span><strong>${moneyRange(r)}</strong> ${ILL}
      <button type="button" class="btn small" data-action="collapse-group" data-g="${g.id}">Done</button></footer>
  </article>`;
}

function dockHTML() {
  const t = projectReplacement(state.groups);
  const n = totalWindows(state.groups);
  const call = ctaHidden() ? "" : callButton("studio_estimate", "dock-cta", `<span class="ic">${phoneIcon(16)}</span><span class="dc-txt"><strong>${CONFIG.phoneDisplay}</strong><small>Call this number to get a quote.</small></span>`);
  return `<div class="dock-inner">
    <div class="dock-est"><span class="dock-label">Replacement estimate · ${n} window${n === 1 ? "" : "s"}</span><span class="dock-line"><strong class="dock-price" aria-live="polite">${moneyRange(t)}</strong> ${ILL}</span></div>
    <div class="dock-actions${call ? "" : " no-call"}">${call}<button type="button" class="btn primary" data-action="goto" data-step="3" aria-label="See my results"><span class="mob-only">Results</span><span class="desk-only">See my results</span>${arrowIcon()}</button></div>
  </div>`;
}

function viewProject() {
  return `<section class="step-project">
  <h1 tabindex="-1">Your windows</h1>
  <p class="lede">Pick what you'd replace them with. The estimate below updates as you go.</p>
  <div id="groups">${state.groups.map(groupHTML).join("")}</div>
  <button type="button" class="btn add" data-action="add-group">+ Add another window type</button>
  <p class="fine">Ranges are for typical professional installation. They are not quotes, and they exclude repairs to walls or framing found during work.</p>
  ${ctaHidden() ? "" : `<p class="fine call-disclosure">${CALL_NOTE}</p>`}
  <div class="actions desk-only"><button type="button" class="btn ghost" data-action="goto" data-step="1">Back</button></div>
  <div class="dock" id="dock"${ctaHidden() ? "" : " data-inline-call"}>${dockHTML()}</div>
</section>`;
}

function refreshGroup(gid, focusId) {
  const idx = state.groups.findIndex(x => x.id === gid);
  const node = $("#g-" + gid);
  if (idx < 0 || !node) return render();
  node.outerHTML = groupHTML(state.groups[idx], idx);
  $("#dock").innerHTML = dockHTML();
  if (focusId) { const f = document.getElementById(focusId); if (f) f.focus(); }
}

/* ---------- Step 4: results (assessment, comparison, explorer, next steps) ---------- */
function unknownEditor(avail) {
  if (!avail.missing.length) return "";
  const pick = (fieldName, label, options) => `<div class="field"><p class="field-label" id="all_${fieldName}_l">${label}</p>
    <div class="chips small grid cols-2" role="radiogroup" aria-labelledby="all_${fieldName}_l">${Object.entries(options).filter(([id]) => id !== "unsure").map(([id, l]) =>
      `<label class="chip" for="all_${fieldName}_${id}"><input type="radio" id="all_${fieldName}_${id}" name="all_${fieldName}" value="${id}" data-all="${fieldName}"${state.groups.every(g => g.existing[fieldName] === id) ? " checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div></div>`;
  return `<div class="missing">
    <h3>Fill in the gaps</h3>
    <p>To include ${avail.missing.map(esc).join("; and ")}, tell us about your current windows. Applies to all window types.</p>
    ${!avail.conduction ? pick("glass", "Current glass", EXISTING_GLASS) : ""}
    ${!avail.maint ? pick("frame", "Current frame", EXISTING_FRAMES) : ""}
    ${!avail.leakage ? pick("leakage", "How drafty are they?", EXISTING_LEAK) : ""}
  </div>`;
}

/** Plain-English headline for each kind of preliminary outcome. */
const RESULT_HEADLINE = {
  repair: "Repair may be worth exploring.",
  improvement: "An upgrade may help, without replacing.",
  no_window_work: "Your windows may not need work.",
  inspection_needed: "An inspection should come first.",
  unknown: "A closer look will tell you more."
};

/** Heating system, climate and financial settings chosen in the explorer. */
function resultsEnv() {
  if (!state.sim) return {};
  const v = sanitizeSim(state.sim).values;
  return { heatingId: v.heatingId, climateId: state.sim.climateId, hdd: v.hdd, period: v.period, discount: v.discount, escalation: v.escalation };
}

const addRange = (a, b) => (a && b ? { low: a.low + b.low, high: a.high + b.high } : a || null);

function resultsData() {
  const o = outcome();
  const c = rangeComparison(state, o, resultsEnv());
  const repairOk = c.avail.repairStatus === "ok";
  const keepName = o.scope === "no_window_work" ? "Keep current windows" : "Repair and keep";
  const heat = side => (c.avail.conduction ? (c.avail.leakage ? addRange(side.heatCond, side.heatLeak) : side.heatCond) : null);
  return { o, c, repairOk, keepName, heatKeep: repairOk ? heat(c.repair) : heat(c.current), heatNew: heat(c.replace) };
}

function assessmentHTML(o) {
  const p = problem();
  return `<article class="res-assess" aria-labelledby="ra-head">
    <div class="ra-top">
      <div class="ra-art">${windowSVG({ ...CARD_ART[p.id], problem: p.id, label: p.label + " illustration" })}</div>
      <div><p class="eyebrow">${esc(CARD_TITLE[p.id] || p.label)} · preliminary</p><h2 id="ra-head" class="ra-head">${esc(RESULT_HEADLINE[o.scope] || o.title)}</h2></div>
    </div>
    <p class="ra-body">${esc(o.summary)}</p>
    ${o.safety ? `<p class="safety"><strong>Safety:</strong> bedroom windows may be needed as an emergency exit. If one can't be opened easily, treat the repair as a priority.</p>` : ""}
    <p class="inspect">${inspectIcon(o.inspection)}<span>${esc(INSPECTION_TEXT[o.inspection] || "")} ${esc(o.inspectNote)}</span></p>
    <details class="oc-more"><summary>${o.causes.length ? "Possible causes and options" : "Options"}</summary>
      <div class="oc-cols">
        ${o.causes.length ? `<div><h3>Possible causes</h3><ul>${o.causes.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
        <div><h3>${o.scope === "unknown" ? "How to find out" : "Options to discuss with a professional"}</h3><ul class="opts">${o.options.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>
      </div>
    </details>
    <p class="ra-note">Based on your answers: ${esc(o.title.toLowerCase())}. This is not a diagnosis; only an in-person inspection can confirm the cause.</p>
  </article>`;
}

/** Sections B–D, re-rendered when explorer settings change. */
function summaryHTML() {
  const { o, c, repairOk, keepName, heatKeep, heatNew } = resultsData();
  const nWin = totalWindows(state.groups);
  const aff = repairOk ? repairEstimate(o, state.answers.affected, nWin).affected : null;
  const affText = aff ? (aff.low === aff.high ? `For ${aff.low} affected window${aff.low === 1 ? "" : "s"}` : `For about ${aff.low}–${aff.high} affected windows`) + (aff.unsure ? " (you weren't sure how many)" : "") : "";
  const need = c.avail.repairNeeds[0] || "An inspection";
  const moneyMax = niceMax(Math.max(1, ...[c.repair.upfront, c.replace.upfront, c.repair.pv, c.replace.pv].filter(Boolean).map(r => roundRange(r.low, r.high).high)));

  // C. heating difference, pairing low with low and high with high
  let diffText = "";
  if (heatKeep && heatNew) {
    const d1 = heatKeep.low - heatNew.low, d2 = heatKeep.high - heatNew.high;
    const lo = Math.min(d1, d2), hi = Math.max(d1, d2);
    if (hi <= 5) diffText = "Little or no difference in window-related heating cost between the two.";
    else if (lo >= 0) diffText = `New windows could lower window-related heating costs by about <strong>${smallRange({ low: lo, high: hi })} a year</strong>.`;
    else diffText = `Depending on the assumptions, new windows could lower window-related heating costs by about <strong>${smallRange({ low: 0, high: hi })} a year</strong>.`;
  }
  const h = HEATING[c.env.heatingId], cl = CLIMATES[c.env.climateId];
  const climateText = cl ? cl.label.toLowerCase() : `${Math.round(c.env.hdd).toLocaleString("en-US")} heating degree days`;

  let verdict;
  if (repairOk && c.repair.pv && c.replace.pv) {
    if (c.repair.pv.high < c.replace.pv.low) verdict = `Under these illustrative assumptions, ${keepName.toLowerCase()} costs less over ${c.opts.period} years across the whole range.`;
    else if (c.replace.pv.high < c.repair.pv.low) verdict = `Under these illustrative assumptions, replacing costs less over ${c.opts.period} years across the whole range.`;
    else verdict = `The ranges overlap, so neither option is clearly lower-cost over ${c.opts.period} years. Real quotes and the condition of your windows will matter most.`;
  } else {
    verdict = `A long-term comparison needs a repair cost. ${esc(need)} would provide one, or enter a repair quote under "Adjust the assumptions".`;
  }

  return `<section class="res-sec" aria-labelledby="h-upfront">
    <h2 id="h-upfront">Upfront cost</h2>
    ${rangeBars("", [
      { key: "repair", name: keepName, r: repairOk ? c.repair.upfront : null, missing: "Not estimated yet", why: repairOk ? "" : `Needs ${need.charAt(0).toLowerCase() + need.slice(1)}.`, sub: affText },
      { key: "replace", name: "Replace now", r: c.replace.upfront, sub: `${nWin} window${nWin === 1 ? "" : "s"} as configured · estimate, not a quote` }
    ], { max: moneyMax, legend: true })}
    ${inlineCallHTML()}
  </section>

  <section class="res-sec" aria-labelledby="h-life">
    <h2 id="h-life">Service life and heating</h2>
    ${rangeBars("Expected service life", [
      { key: "repair", name: o.scope === "no_window_work" ? "Current windows" : "After repair", r: repairOk ? c.repair.life : null, missing: "Depends on the inspection", sub: o.scope === "no_window_work" ? "Remaining life" : "Remaining life of the current windows" },
      { key: "replace", name: "New windows", r: c.replace.life }
    ], { fmt: yearsRange, axis: v => v + " yrs" })}
    ${heatNew ? rangeBars("Window-related heating cost per year", [
      { key: "repair", name: repairOk ? (o.scope === "no_window_work" ? "Current windows" : "After repair") : "Current windows, as they are", r: heatKeep },
      { key: "replace", name: "New windows", r: heatNew }
    ], { fmt: r => smallRange(r) + " / yr", round: false }) : `<div class="rbars"><h3>Window-related heating cost per year</h3><p class="na-block">Not estimated: we need your current glass type. Add it below.</p></div>`}
    ${diffText ? `<p class="heat-diff">${diffText}</p>` : ""}
    <p class="fine">Only the heat lost through these windows${c.avail.leakage ? ", including air leakage" : " (air leakage not included)"}, not your home's total energy bill. Assumes a ${esc(h.label.toLowerCase())} and ${esc(climateText)}.</p>
    ${unknownEditor(c.avail)}
  </section>

  <section class="res-sec" aria-labelledby="h-long">
    <h2 id="h-long">Long-term cost, ${c.opts.period} years</h2>
    ${rangeBars("", [
      { key: "repair", name: keepName, r: c.repair.pv || null, missing: "Needs a repair cost", sub: c.repair.pv ? "Repair now, replace later" : "" },
      { key: "replace", name: "Replace now", r: c.replace.pv }
    ], { max: moneyMax })}
    <p class="verdict">${verdict} <strong>This isn't a recommendation.</strong></p>
    <p class="fine">Ownership cost in today's dollars: upfront cost, later replacement, window-related heating${c.avail.maint ? " and maintenance" : ""}, with credit for remaining life at the end.</p>
  </section>`;
}

function refreshSummary() {
  const host = $("#res-summary");
  if (!host) return;
  host.innerHTML = summaryHTML();
  observeInline();
}

function exploreHTML(o) {
  if (!state.sim) state.sim = simulatorDefaults(state, o);
  const s = state.sim;
  const h = HEATING[s.heatingId];
  const repMax = Math.max(1000, Math.ceil(((projectReplacement(state.groups)?.high || 10000) * 2) / 1000) * 1000);
  const avail = availability(state, o);
  const def = rangeComparison(state, o);
  const rangeHelp = r => (r ? `Illustrative range ${moneyRange(r)}; the default is its middle. Use your own quote if you have one.` : "");
  return `<details class="explore noprint" id="explore"${state.exploreOpen ? " open" : ""}>
    <summary><span><strong>Adjust the assumptions</strong><small>A what-if chart of costs over time</small></span></summary>
    <p class="help">A what-if for the exact values you set, not an estimate: the ranges above are the estimates. Heating system, climate and the financial settings also update those ranges; costs and lives you enter here change the chart only.</p>
    <div class="sim">
      <div class="chart-card">
        <div class="chart-head"><h3>What-if: cumulative cost ${ILL}</h3>
          <ul class="legend"><li><span class="lkey lkey-repair"></span>${o.scope === "no_window_work" ? "Keep current windows" : "Repair and keep"}</li><li><span class="lkey lkey-replace"></span>Replace now</li></ul></div>
        <div id="chart" class="chart"></div>
      </div>
      <div class="sim-notes">
        <p id="sim-summary" class="sim-summary" aria-live="polite"></p>
        <p class="chart-sub">Present value in today's dollars. The small dip in the final year is the credit for windows that still have useful life left.</p>
        <details class="table-toggle"><summary>Show as a table</summary><div id="chart-table"></div></details>
      </div>
      <form class="controls" id="sim-form" onsubmit="return false">
        <h3 class="controls-title">Assumptions</h3>
        ${slider("repairCost", o.scope === "no_window_work" ? "Repair cost (none needed)" : "Repair cost, total", s.repairCost, 0, repMax, 50, money, { allowEmpty: true, unit: "$", help: s.repairCost === null ? "Not estimated for this problem. Enter a figure from a repair quote to compare." : rangeHelp(def.repair.upfront) })}
        ${slider("replaceCost", "Replacement cost, total", s.replaceCost, 0, repMax, 100, money, { unit: "$", help: rangeHelp(def.replace.upfront) })}
        ${slider("repairLife", "Remaining life after repair", s.repairLife, 1, 30, 1, v => v + " years", { unit: "yrs" })}
        ${slider("newLife", "Expected life of new windows", s.newLife, 5, 60, 1, v => v + " years", { unit: "yrs" })}
        <fieldset class="ctl ctl-cards"><legend>Heating system</legend>
          ${simCards("heating", "heatingId", Object.values(HEATING).map(x => [x.id, x.label]), s.heatingId)}</fieldset>
        ${slider("price", `Energy price ($ per ${h.unit})`, s.price, 0, h.priceMax, h.priceStep, v => "$" + v, { unit: "$/" + h.unit })}
        <fieldset class="ctl ctl-cards"><legend>Winter climate</legend>
          ${simCards("climate", "climateId", [...Object.values(CLIMATES).map(x => [x.id.replace("hdd_", ""), `${esc(x.label)}<small>~${Math.round((x.low + x.high) / 2).toLocaleString("en-US")} HDD</small>`]), ["custom", "Custom<small>Set in advanced</small>"]], s.climateId, true)}
          <p class="help">Heating degree days (HDD) measure how cold a place is over a year. Presets are rough placeholders.</p></fieldset>
        <details class="advanced"${s.period !== DEFAULTS.period || s.discount !== DEFAULTS.discount || s.escalation !== DEFAULTS.escalation || s.climateId === "custom" ? " open" : ""}><summary>Advanced financial settings</summary>
          ${slider("hdd", "Heating degree days (°F·days)", s.hdd, 0, 12000, 100, v => v.toLocaleString("en-US"), { help: "Set your own value; choosing a preset above resets it." })}
          ${slider("period", "Analysis period", s.period, 5, 50, 1, v => v + " years", { unit: "yrs", help: "Both paths are compared over the same number of years." })}
          ${slider("discount", "Real discount rate", Math.round(s.discount * 1000) / 10, 0, 15, 0.5, v => v + "%", { unit: "%", help: "How much less a dollar in the future is worth to you than a dollar today, after inflation." })}
          ${slider("escalation", "Energy price change per year", Math.round(s.escalation * 1000) / 10, -5, 10, 0.5, v => v + "%", { unit: "%", help: "Above or below general inflation." })}
          ${avail.leakage ? "" : `<p class="help">Air leakage is left out because the draftiness of your current windows is "Not sure".</p>`}
        </details>
        <button type="button" class="btn small ghost" data-action="sim-reset">Reset to defaults</button>
      </form>
    </div>
  </details>`;
}

function viewResults() {
  const p = problem(), o = outcome();
  const c = rangeComparison(state, o, resultsEnv());
  const answers = [...visibleQuestions(p, state.answers), AFFECTED_QUESTION].map(q => {
    const opt = q.options.find(x => x.id === state.answers[q.id]);
    return `<li><span>${esc(q.text)}</span> <strong>${esc(opt ? opt.label : "—")}</strong></li>`;
  }).join("");
  const lean = state.leaning;
  const leanChip = (id, label) => `<label class="chip" for="lean_${id}"><input type="radio" id="lean_${id}" name="lean" value="${id}" data-lean${lean === id ? " checked" : ""}><span>${label}</span></label>`;
  const assumptionsRepair = [
    o.reducesAirLeakage ? "Assumes the repair makes the affected windows about as airtight as a new window. Unverified." : "",
    o.addsStormPanel ? "Assumes storm panels reduce heat loss through the glass by a placeholder 25–50%." : "",
    "When the current windows reach the end of their remaining life, they are replaced with the windows you configured."
  ].filter(Boolean);
  return `<section class="step-results">
  <h1 tabindex="-1" class="sr-only-mobile">Your results</h1>
  ${assessmentHTML(o)}
  <p class="res-ill">${ILL} Cost, service-life and energy figures are illustrative placeholders, not validated market estimates. Ranges are wide on purpose. Don't use them for budgeting; get quotes from qualified professionals.</p>
  <div id="res-summary">${summaryHTML()}</div>
  ${exploreHTML(o)}
  <details class="assumptions"><summary>What these numbers include and leave out</summary>
    <ul>
      <li>All prices, service lives and energy inputs are illustrative placeholders, not market data.</li>
      <li>Heat loss through glass and frame (conduction) and air leakage are estimated separately. Cooling, sun heat gain and the rest of your house are not included.</li>
      ${assumptionsRepair.map(a => `<li>${esc(a)}</li>`).join("")}
      <li>Long-term cost is a present value over a common ${c.opts.period}-year period, at a ${Math.round(c.opts.discount * 1000) / 10}% real discount rate, with credit for the remaining value of windows still in service at the end.</li>
      <li>Low and high ends combine the low and high ends of every input. They show the spread of the inputs, not a probability.</li>
    </ul>
  </details>

  <section class="res-next" aria-labelledby="h-next">
    <h2 id="h-next">Next steps</h2>
    <div id="callslot" class="noprint">${ctaHidden() ? "" : callCardHTML()}</div>
    <div class="leaning noprint">
      <h3>Which way are you leaning?</h3>
      <p class="help">Optional. If you're only interested in repair, we'll hide the replacement phone number.</p>
      <div class="chips" role="radiogroup" aria-label="Which way are you leaning?">
        ${leanChip("replace", "Replacing some or all windows")}${leanChip("repair", "Only repairing what I have")}${leanChip("unsure", "Not sure yet")}
      </div>
    </div>
    <div id="nextsteps" class="noprint" aria-live="polite">${nextStepsHTML()}</div>
    <details class="rep-more">
      <summary>Your answers and project</summary>
      <ul class="rep-answers">${answers}</ul>
      <ul class="rep-groups">${state.groups.map(g => `<li><span class="rg-art">${windowSVG({ ...g.proposed, label: summaryLine(g) })}</span><span>${clampQty(g.qty)} × ${esc(summaryLine(g))}, ${esc(INSTALLS[g.proposed.install].label.toLowerCase())} installation</span></li>`).join("")}</ul>
    </details>
  </section>
  <div class="actions noprint">
    ${IN_APP ? "" : `<button type="button" class="btn ghost" data-action="print">Print or save</button>`}
    <button type="button" class="btn ghost" data-action="restart">Start over</button>
    <button type="button" class="btn ghost desk-only" data-action="goto" data-step="2">Back</button>
  </div>
</section>`;
}

/* Explorer controls */
function slider(id, label, value, min, max, stepV, fmt, { help = "", allowEmpty = false, unit = "" } = {}) {
  const empty = value === null || value === "";
  return `<div class="ctl" data-ctl="${id}">
    <div class="ctl-top"><label for="sim-${id}">${label}</label>
      <span class="ctl-num"><input type="number" inputmode="decimal" id="sim-${id}-n" data-sim="${id}" min="${min}" max="${max}" step="${stepV}" value="${empty ? "" : value}" aria-label="${label}${unit ? " in " + unit : ""}"${allowEmpty ? ' placeholder="Enter"' : ""}>${unit ? `<span class="unit">${unit}</span>` : ""}</span></div>
    <input type="range" id="sim-${id}" data-sim="${id}" min="${min}" max="${max}" step="${stepV}" value="${empty ? min : value}"${empty ? " data-empty" : ""} aria-valuetext="${empty ? "not set" : esc(fmt(value))}">
    ${help ? `<p class="help">${help}</p>` : ""}
    <p class="field-error" id="err-${id}" hidden></p>
  </div>`;
}

/** Large tappable choice cards (radio inputs) instead of a dropdown. */
function simCards(key, simId, options, current, rawLabel = false) {
  return `<div class="chips small grid cols-2">${options.map(([id, label]) =>
    `<label class="chip" for="sim-${key}-${id}"><input type="radio" id="sim-${key}-${id}" name="sim-${key}" value="${id}" data-sim="${simId}"${id === current ? " checked" : ""}><span><span class="chip-text">${rawLabel ? label : esc(label)}</span></span></label>`).join("")}</div>`;
}

const PCT = new Set(["discount", "escalation"]);
// Explorer settings that also change the summary ranges.
const SUMMARY_SIM = new Set(["hdd", "period", "discount", "escalation"]);

function readSim(id, raw) {
  if (id === "heatingId" || id === "climateId") return raw;
  if (raw === "") return id === "repairCost" ? null : "";
  const n = Number(raw);
  return PCT.has(id) ? n / 100 : n;
}

function drawSim() {
  const host = $("#chart");
  if (!host || !state.sim || !$("#explore")?.open) return;
  const o = outcome();
  const r = pointComparison(state, o, state.sim);
  for (const id of ["repairCost", "replaceCost", "repairLife", "newLife", "price", "hdd", "period", "discount", "escalation"]) {
    const e = $("#err-" + id);
    if (!e) continue;
    const msg = r.errors[id] && !(id === "repairCost" && state.sim.repairCost === null) ? r.errors[id] + (id === "discount" || id === "escalation" ? " (%)" : "") : "";
    e.textContent = msg ? msg + ". Using the nearest allowed value." : "";
    e.hidden = !msg;
  }
  const N = r.opts.period;
  const series = [];
  if (r.repair) series.push({ id: "repair", label: o.scope === "no_window_work" ? "Keep current windows" : "Repair and keep", short: o.scope === "no_window_work" ? "Keep" : "Repair", color: "#c0682a", values: r.repair.cumulative, markers: r.repair.replacementYears });
  series.push({ id: "replace", label: "Replace now", short: "Replace", color: "#2a78b0", dash: "6 4", values: r.replace.cumulative, markers: r.replace.replacementYears });
  const data = { series, years: N, height: isMobile() ? 190 : undefined, ariaLabel: `Cumulative present-value cost over ${N} years for ${series.map(x => x.label).join(" and ")}` };
  renderChart(host, data);
  renderTable($("#chart-table"), data);
  const sum = $("#sim-summary");
  const omit = [];
  if (!r.avail.conduction) omit.push("heating costs (current glass type unknown)");
  else if (!r.avail.leakage) omit.push("air leakage (draftiness unknown)");
  if (!r.avail.maint) omit.push("maintenance (current frame material unknown)");
  const omitText = omit.length ? ` Not included: ${omit.join("; ")}.` : "";
  if (!r.repair) {
    sum.textContent = `Enter a repair cost to compare the two paths over ${N} years. The chart shows replacing now for the values you set.${omitText}`;
    return;
  }
  const x = crossover(r.repair.cumulative, r.replace.cumulative);
  const a = r.repair.total, b = r.replace.total;
  const close = Math.abs(a - b) < 0.1 * Math.max(a, b);
  let text = `With the values you set, over ${N} years:`;
  if (close) text += " the two paths end within 10% of each other, well inside the uncertainty of these inputs.";
  else text += ` ${a < b ? series[0].label.toLowerCase() : "replacing now"} ends lower.`;
  if (x) text += ` The lines cross around year ${x}.`;
  text += " Markers show when new windows are bought." + omitText;
  sum.textContent = text;
}

/** Round a maximum up to 1, 2, 2.5 or 5 × 10^k for a clean scale end. */
function niceMax(v) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1))));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/**
 * Low–high range bars on one shared scale. Each bar runs from the low to the
 * high end, with a marker at each end, and is labelled with its name and
 * value (identity never relies on colour alone).
 */
function rangeBars(title, rows, { fmt = moneyRange, axis = money, max = null, round = true, legend = false } = {}) {
  const ends = r => (fmt === moneyRange && round ? roundRange(r.low, r.high) : r);
  const top = max || niceMax(Math.max(1, ...rows.filter(x => x.r).map(x => ends(x.r).high)));
  const bar = x => {
    const head = `<div class="rb-top"><span class="rb-name"><span class="key key-${x.key}" aria-hidden="true"></span>${esc(x.name)}</span>`;
    if (!x.r) return `<li class="rb">${head}<span class="rb-val na">${esc(x.missing)}</span></div><div class="rb-track empty" aria-hidden="true"></div>${x.why ? `<p class="rb-sub">${esc(x.why)}</p>` : ""}</li>`;
    const { low, high } = ends(x.r);
    const l = Math.min(97.5, (low / top) * 100), w = Math.min(100 - l, Math.max(2.5, ((high - low) / top) * 100));
    return `<li class="rb">${head}<strong class="rb-val">${fmt(x.r)}</strong></div><div class="rb-track" aria-hidden="true"><span class="rb-fill rb-${x.key}" style="left:${l.toFixed(2)}%;width:${w.toFixed(2)}%"><i class="rb-cap"></i><i class="rb-cap"></i></span></div>${x.sub ? `<p class="rb-sub">${esc(x.sub)}</p>` : ""}</li>`;
  };
  return `<div class="rbars">${title ? `<h3>${title}</h3>` : ""}<ul>${rows.map(bar).join("")}</ul><div class="rb-axis" aria-hidden="true"><span>${axis(0)}</span>${legend ? `<span class="rb-legend"><i class="rb-cap"></i>low<span class="rb-legend-line"></span>high<i class="rb-cap"></i></span>` : ""}<span>${axis(top)}</span></div></div>`;
}

function arrowIcon() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
}

/* ---------- phone CTAs ---------- */
const CALL_NOTE = `Allocata Media is an independent advertising platform, not a window replacement contractor. Calls are connected through our partner network to participating window replacement companies, who provide any quote. We may be paid when you call. <a href="/privacy.html#calls">How calls are handled</a>`;
const DEV_FLAG = `<p class="devflag">Calling is turned off in this development preview until production approval.</p>`;

/** Replacement CTAs are hidden only when the user says they want repair only. */
const ctaHidden = () => state.leaning === "repair";

/**
 * A phone CTA. Enabled: a tel: link that records phone_click with its
 * location. Development: a disabled button that still shows the number.
 */
function callButton(location, cls, inner, id = "") {
  const idAttr = id ? ` id="${id}"` : "";
  if (CONFIG.callCtaEnabled) return `<a${idAttr} class="${cls}" href="${CONFIG.phoneHref}" data-studio-call="${location}" aria-label="Call ${CONFIG.phoneDisplay}. Call this number to get a quote.">${inner}</a>`;
  return `<button type="button"${idAttr} class="${cls}" disabled aria-describedby="dev-call-note" title="Calling is turned off in this development preview">${inner}</button>`;
}

function inlineCallHTML() {
  if (ctaHidden()) return "";
  return `<div class="callinline" data-inline-call>
    <p class="ci-lead">Considering replacement? <strong>Call this number to get a quote.</strong></p>
    ${callButton("studio_estimate", "cta cta-ink", `${phoneIcon()}<span>Call ${CONFIG.phoneDisplay}</span>`)}
    ${CONFIG.callCtaEnabled ? "" : DEV_FLAG}
    <p class="call-note">${CALL_NOTE}</p>
  </div>`;
}

function callCardHTML() {
  return `<div class="callcard" data-inline-call>
    <p class="eyebrow">Considering replacement?</p>
    <h2>Call this number to get a quote.</h2>
    <p>Speak with a participating window replacement company about your home. Any quote comes from them, not from this tool.</p>
    ${callButton("studio_report", "cta", `${phoneIcon()}<span>Call ${CONFIG.phoneDisplay}</span>`)}
    ${CONFIG.callCtaEnabled ? "" : DEV_FLAG}
    <p class="call-note">${CALL_NOTE}</p>
  </div>`;
}

/** Header (desktop) and fixed bottom bar (mobile), outside #app. */
let inlineObserver = null;
function renderChrome() {
  const hidden = ctaHidden();
  const hdr = $("#hdr-call"), sticky = $("#sticky-call");
  hdr.innerHTML = hidden ? "" : callButton("studio_header", "hdr-cta",
    `<span class="ic">${phoneIcon(17)}</span><span class="hdr-txt"><strong>${CONFIG.phoneDisplay}</strong><small>Call this number to get a quote.</small></span>`);
  sticky.innerHTML = hidden ? "" : callButton("studio_mobile_sticky", "callbar",
    `<span class="ic">${phoneIcon(19)}</span><span class="cb-txt"><strong>Call ${CONFIG.phoneDisplay}</strong><small>Call this number to get a quote.${CONFIG.callCtaEnabled ? "" : " (Calling off in preview)"}</small></span>`, "callbar");
  document.body.classList.toggle("has-callbar", !hidden);
  observeInline();
}

/**
 * Show the mobile bar only while no inline CTA is on screen (no duplicates)
 * and while the analytics consent banner is closed (one bottom layer at a
 * time, so neither covers the other or the page's controls).
 */
let inlineVisible = new Set();
function updateBar() {
  const bar = $("#callbar");
  const on = !!bar && inlineVisible.size === 0;
  if (bar) bar.classList.toggle("show", on);
  document.body.classList.toggle("callbar-on", on);
}
function observeInline() {
  if (inlineObserver) inlineObserver.disconnect();
  const bar = $("#callbar");
  if (!bar) return;
  const targets = [...document.querySelectorAll("[data-inline-call]")];
  const onScreen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight && r.height > 0; };
  inlineVisible = new Set(targets.filter(onScreen));
  updateBar();
  if (!("IntersectionObserver" in window) || !targets.length) return;
  inlineObserver = new IntersectionObserver(entries => {
    for (const e of entries) { if (e.isIntersecting) inlineVisible.add(e.target); else inlineVisible.delete(e.target); }
    updateBar();
  });
  targets.forEach(t => inlineObserver.observe(t));
}

/* The consent banner comes from /assets/site.js and toggles its hidden attribute. */
function consentOpen() { const b = document.querySelector(".ac-banner"); return !!b && !b.hidden && document.body.classList.contains("consent-ready"); }
function syncConsent() {
  const open = consentOpen();
  document.body.classList.toggle("consent-open", open);
  const b = document.querySelector(".ac-banner");
  // Reserve room so every control can be scrolled above the open banner.
  document.body.style.setProperty("--consent-h", open && b ? b.offsetHeight + 24 + "px" : "0px");
  updateBar();
}
new MutationObserver(syncConsent).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });

function repairGuideHTML() {
  return `<div class="guidecard">
    <p class="eyebrow">Repairing what you have</p>
    <h2>Finding the right help for a repair</h2>
    <ul>
      <li>Look for a local window repair specialist, a glazier (for glass units) or a window restoration specialist (for older wood windows).</li>
      <li>Ask what is causing the problem, what the repair includes, and how long it is expected to last.</li>
      <li>Ask for a written estimate, and compare more than one if you can.</li>
      <li>For leaks or rot, ask them to check the wall and flashing around the window too.</li>
    </ul>
    <p class="fine">The phone number on this site connects to window <em>replacement</em> companies, so it isn't the right line for repair-only work.</p>
  </div>`;
}

function nextStepsHTML() {
  if (state.leaning === "repair") return `<p class="note">Got it. We've hidden the replacement phone number, because it connects to window replacement companies. You can change your answer above at any time.</p>${repairGuideHTML()}`;
  if (state.leaning === "unsure") return `<p class="note">That's fine. Getting a professional opinion on the cause usually helps. If you'd like a replacement quote to compare, use the number above. For repairs, see below.</p>${repairGuideHTML()}`;
  return "";
}

function phoneIcon(size = 20) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`;
}

/* ---------------- events ---------------- */
function pickProblem(id) {
  if (!getProblem(id)) return;
  if (state.problemId !== id) { state.problemId = id; state.answers = {}; state.sim = null; state.maxStep = 0; }
  track("problem_selected", { problem: id }, id);
  allowConsentBanner();
  app.querySelectorAll(".pcard").forEach(b => { const on = b.dataset.id === id; b.classList.toggle("selected", on); b.setAttribute("aria-pressed", on); });
  setTimeout(() => goTo(1), reducedMotion() ? 0 : 140);
}

/*
 * The analytics consent banner (from /assets/site.js) is held back until the
 * visitor's first tap, so the first screen is the tool itself. Google
 * Analytics stays off until it is accepted, exactly as before; the banner's
 * wording, buttons and stored choice are unchanged. "Analytics choices" in
 * the footer opens it at any time.
 */
function allowConsentBanner() { document.body.classList.add("consent-ready"); syncConsent(); }
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-consent-settings]")) allowConsentBanner(); }, true);

function markCustomized() { track("estimate_customized", {}, "once"); }

// Phone CTAs (header, mobile bar, inline): one phone_click per click, only
// when calling is enabled. The tel: link itself is never blocked.
const CALL_LOCATIONS = new Set(["studio_header", "studio_mobile_sticky", "studio_estimate", "studio_report"]);
document.addEventListener("click", e => {
  const call = e.target.closest && e.target.closest("a[data-studio-call]");
  if (!call || !CONFIG.callCtaEnabled) return;
  const loc = call.dataset.studioCall;
  if (CALL_LOCATIONS.has(loc)) track("phone_click", { cta_location: loc });
});

// App bar back button (mobile): previous step.
$("#ab-back").addEventListener("click", () => goTo(state.step - 1));

/** After an answer, bring the next unanswered question (or the result) into view. */
function advanceFrom(qid) {
  const sets = [...app.querySelectorAll("fieldset.q")];
  const idx = sets.findIndex(f => f.querySelector(`input[data-q="${qid}"]`));
  const next = sets.slice(idx + 1).find(f => !f.querySelector("input:checked"));
  const target = next || (outcome() ? $("#outcome") : null);
  if (!target) return;
  const r = target.getBoundingClientRect();
  if (r.top > window.innerHeight * 0.5 || r.top < 60) target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
}

// Progress bar (outside #app): jump to a completed step.
$("#progress").addEventListener("click", e => {
  const t = e.target.closest('[data-action="goto"]');
  if (t) goTo(Number(t.dataset.step));
});

app.addEventListener("click", e => {
  const t = e.target.closest("[data-action]");
  if (!t || t.disabled) return;
  const a = t.dataset.action, gid = Number(t.dataset.g);
  const g = state.groups.find(x => x.id === gid);
  switch (a) {
    case "goto": goTo(Number(t.dataset.step)); break;
    case "pick": pickProblem(t.dataset.id); break;
    case "qty": if (g) {
      g.qty = clampQty(g.qty + Number(t.dataset.d)); markCustomized(); state.sim = null; refreshGroup(gid);
      const again = $(`#g-${gid} [data-action="qty"][data-d="${t.dataset.d}"]`);
      (again && !again.disabled ? again : $("#qty-" + gid))?.focus();
    } break;
    case "view": state.view[gid] = t.dataset.view; refreshGroup(gid); $(`#g-${gid} [data-action="view"][data-view="${t.dataset.view}"]`)?.focus(); break;
    case "edit-group": state.open.add(gid); refreshGroup(gid); $(`#g-${gid} h2`)?.scrollIntoView({ block: "nearest" }); break;
    case "collapse-group": state.open.delete(gid); refreshGroup(gid); $(`#g-${gid} [data-action="edit-group"]`)?.focus(); break;
    case "add-group": case "dup-group": {
      const ng = newGroup(a === "add-group" ? 1 : (g ? g.qty : 1));
      if (a === "dup-group" && g) { ng.proposed = { ...g.proposed }; ng.existing = { ...g.existing }; }
      else { ng.existing = { ...state.groups[0].existing }; }
      const at = a === "dup-group" ? state.groups.indexOf(g) + 1 : state.groups.length;
      state.groups.splice(at, 0, ng);
      state.open.clear(); state.open.add(ng.id); state.sim = null;
      track("window_group_added", { method: a === "add-group" ? "add" : "duplicate" });
      render();
      const node = $("#g-" + ng.id); node?.scrollIntoView({ behavior: "smooth", block: "start" }); node?.querySelector("h2")?.setAttribute("tabindex", "-1"); node?.querySelector("h2")?.focus({ preventScroll: true });
      break;
    }
    case "remove-group": {
      if (state.groups.length <= 1 || !g) break;
      const idx = state.groups.indexOf(g);
      state.groups.splice(idx, 1); state.open.delete(gid); state.sim = null;
      render();
      const target = state.groups[Math.max(0, idx - 1)];
      $(`#g-${target.id} h2`)?.setAttribute("tabindex", "-1"); $(`#g-${target.id} h2`)?.focus();
      break;
    }
    case "sim-reset": state.sim = simulatorDefaults(state, outcome()); render(); drawSim(); break;
    case "print": window.print(); break;
    case "restart":
      state.problemId = null; state.answers = {}; state.groups = [newGroup(6)]; state.open = new Set([state.groups[0].id]); state.view = {}; state.sim = null; state.leaning = null; state.exploreOpen = false; state.maxStep = 0;
      goTo(0); break;
  }
});

app.addEventListener("change", e => {
  const t = e.target;
  if (t.dataset.q) {
    state.answers[t.dataset.q] = t.value;
    // Drop answers to questions that are no longer shown.
    const p = problem();
    const vis = new Set(visibleQuestions(p, state.answers).map(q => q.id));
    for (const q of p.questions) if (!vis.has(q.id)) delete state.answers[q.id];
    state.sim = null;
    const focusId = t.id;
    render();
    document.getElementById(focusId)?.focus({ preventScroll: true });
    advanceFrom(t.dataset.q);
    return;
  }
  if (t.dataset.field === "qty") {
    const g = state.groups.find(x => x.id === Number(t.dataset.g));
    const raw = t.value.trim(), n = Number(raw);
    const err = $("#qty-err-" + t.dataset.g);
    let msg = "";
    if (raw === "" || !Number.isFinite(n)) msg = "Enter a number of windows from 1 to " + MAX_QTY + ".";
    else if (n < 1 || n > MAX_QTY || Math.round(n) !== n) msg = "Use a whole number from 1 to " + MAX_QTY + ".";
    g.qty = clampQty(raw === "" ? g.qty : n); state.sim = null; markCustomized();
    refreshGroup(g.id, "qty-" + g.id);
    const err2 = $("#qty-err-" + g.id);
    if (msg && err2) { err2.textContent = msg + " Using " + g.qty + "."; err2.hidden = false; }
    return;
  }
  if (t.dataset.field) {
    const g = state.groups.find(x => x.id === Number(t.dataset.g));
    g[t.dataset.view][t.dataset.field] = t.value;
    state.sim = null; markCustomized();
    refreshGroup(g.id, t.id);
    return;
  }
  if (t.dataset.all) {
    for (const g of state.groups) g.existing[t.dataset.all] = t.value;
    state.sim = null;
    const id = t.id; render(); document.getElementById(id)?.focus();
    return;
  }
  if (t.hasAttribute("data-lean")) {
    state.leaning = t.value;
    $("#callslot").innerHTML = ctaHidden() ? "" : callCardHTML();
    $("#nextsteps").innerHTML = nextStepsHTML();
    refreshSummary();
    renderChrome();
    return;
  }
  if (t.dataset.sim) {
    // "change" = a completed adjustment (slider released, number committed)
    track("economic_simulator_used", {}, "once");
    if (t.dataset.sim === "heatingId") {
      state.sim.heatingId = t.value;
      state.sim.price = Math.round(((HEATING[t.value].price.low + HEATING[t.value].price.high) / 2) * 100) / 100;
      render(); drawSim(); $('input[name="sim-heating"]:checked')?.focus({ preventScroll: true }); return;
    }
    if (t.dataset.sim === "climateId") {
      state.sim.climateId = t.value;
      if (t.value !== "custom") { const cl = CLIMATES[t.value]; state.sim.hdd = Math.round((cl.low + cl.high) / 2); }
      render(); drawSim(); $('input[name="sim-climate"]:checked')?.focus({ preventScroll: true }); return;
    }
    syncSim(t);
    if (SUMMARY_SIM.has(t.dataset.sim)) refreshSummary();
  }
});

function syncSim(t) {
  const id = t.dataset.sim;
  let v = readSim(id, t.value);
  state.sim[id] = v;
  if (id === "hdd") state.sim.climateId = "custom";
  const range = $("#sim-" + id), num = $("#sim-" + id + "-n");
  if (t.type === "range") { if (num) num.value = t.value; range?.removeAttribute("data-empty"); }
  else if (range && t.value !== "") { range.value = t.value; range.removeAttribute("data-empty"); }
  if (range) range.setAttribute("aria-valuetext", t.value === "" ? "not set" : t.value);
  if (id === "hdd") { const c = $("#sim-climate-custom"); if (c) c.checked = true; }
  drawSim();
}

// Live updates while dragging sliders or typing (no analytics here).
app.addEventListener("input", e => {
  const t = e.target;
  if (t.dataset.sim && t.dataset.sim !== "heatingId" && t.dataset.sim !== "climateId") syncSim(t);
});

let resizeTimer;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (state.step === 4) drawSim(); }, 150); });

/* ---------------- start ---------------- */
document.documentElement.classList.add("app-ready");
if (!CONFIG.callCtaEnabled) $("#dev-call-note").textContent = " Calling is turned off in this preview until production approval.";
if (!CONFIG.deferConsentUntilInteraction) document.body.classList.add("consent-ready");
syncConsent();
goTo(0, { push: false, focus: false });
// A card tapped while the scripts were still loading (see index.html).
window.__appReady = true;
if (window.__earlyPick) pickProblem(window.__earlyPick);
