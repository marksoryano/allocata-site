/*
 * Lightweight SVG line chart: cumulative cost over time.
 * - one y-axis, recessive grid, 2px lines, direct end labels + legend
 * - crosshair + tooltip on pointer and keyboard (arrow keys)
 * - markers at new-window years
 * - a data table view is rendered separately (renderTable)
 * Series labels are inserted with textContent, never innerHTML.
 */

const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
};

/** A "nice" tick step (1, 2, 2.5 or 5 x 10^k) giving about 4 intervals. */
function niceStep(range) {
  const raw = Math.max(range, 1) / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

const money = v => "$" + Math.round(v).toLocaleString("en-US");
const short = v => (Math.abs(v) >= 1000 ? "$" + (v / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "k" : money(v));

/**
 * host: element; data: { series: [{ id, label, color, dash, values, markers }], years }
 */
export function renderChart(host, data) {
  host.textContent = "";
  const width = Math.max(280, host.clientWidth || 600);
  const narrow = width < 520;
  const height = data.height || (narrow ? 240 : 300);
  const m = { top: 14, right: narrow ? 64 : 104, bottom: 34, left: narrow ? 46 : 58 };
  const iw = width - m.left - m.right, ih = height - m.top - m.bottom;
  const N = data.years;
  const all = data.series.flatMap(s => s.values);
  const rawMin = Math.min(0, ...all), rawMax = Math.max(...all, 1);
  const yStep = niceStep(rawMax - rawMin);
  const yMin = Math.floor(rawMin / yStep) * yStep, yMax = Math.ceil(rawMax / yStep) * yStep;
  const ticks = Math.round((yMax - yMin) / yStep);
  const X = t => m.left + (t / N) * iw;
  const Y = v => m.top + ih - ((v - yMin) / (yMax - yMin)) * ih;

  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, width, height, class: "chart-svg", role: "img", "aria-label": data.ariaLabel || "Cumulative cost chart" });

  // Grid + y ticks
  const g = el("g", { class: "grid" }, svg);
  for (let i = 0; i <= ticks; i++) {
    const v = yMin + yStep * i;
    el("line", { x1: m.left, x2: m.left + iw, y1: Y(v), y2: Y(v), stroke: v === 0 ? "#9aa39d" : "#e6e1d6", "stroke-width": 1 }, g);
    const t = el("text", { x: m.left - 8, y: Y(v) + 4, "text-anchor": "end", class: "tick" }, g);
    t.textContent = short(v);
  }
  const step = N <= 10 ? 1 : N <= 20 ? 5 : N <= 40 ? 10 : 10;
  for (let t = 0; t <= N; t += step) {
    const tx = el("text", { x: X(t), y: m.top + ih + 20, "text-anchor": "middle", class: "tick" }, g);
    tx.textContent = t === 0 ? "Now" : "Yr " + t;
  }

  // Lines
  const labelYs = [];
  for (const s of data.series) {
    const d = s.values.map((v, t) => `${t ? "L" : "M"}${X(t).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
    el("path", { d, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-dasharray": s.dash || "none" }, svg);
    for (const yr of s.markers || []) {
      if (yr > 0 && yr < N) el("circle", { cx: X(yr), cy: Y(s.values[yr]), r: 4.5, fill: s.color, stroke: "#fff", "stroke-width": 2 }, svg);
    }
    labelYs.push({ s, y: Y(s.values[N]) });
  }
  // Direct end labels with simple collision avoidance
  labelYs.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labelYs.length; i++) if (labelYs[i].y - labelYs[i - 1].y < 18) labelYs[i].y = labelYs[i - 1].y + 18;
  for (const { s, y } of labelYs) {
    // Names only: a single end total would read as a point estimate.
    const t1 = el("text", { x: m.left + iw + 8, y: Math.min(height - 22, y) + 4, class: "end-label" }, svg);
    t1.textContent = s.short || s.label;
  }

  // Crosshair + tooltip
  const cross = el("line", { y1: m.top, y2: m.top + ih, stroke: "#182a29", "stroke-opacity": 0.35, "stroke-width": 1, visibility: "hidden" }, svg);
  const dots = data.series.map(s => el("circle", { r: 4, fill: s.color, stroke: "#fff", "stroke-width": 2, visibility: "hidden" }, svg));
  const hit = el("rect", { x: m.left, y: m.top, width: iw, height: ih, fill: "transparent", tabindex: 0, class: "chart-hit", "aria-label": "Chart. Use the left and right arrow keys to read values by year." }, svg);
  host.appendChild(svg);

  const tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.hidden = true;
  host.appendChild(tip);

  let current = null;
  function show(t) {
    t = Math.max(0, Math.min(N, Math.round(t)));
    current = t;
    cross.setAttribute("x1", X(t)); cross.setAttribute("x2", X(t)); cross.setAttribute("visibility", "visible");
    data.series.forEach((s, i) => { dots[i].setAttribute("cx", X(t)); dots[i].setAttribute("cy", Y(s.values[t])); dots[i].setAttribute("visibility", "visible"); });
    tip.textContent = "";
    const h = document.createElement("div"); h.className = "tip-year"; h.textContent = t === 0 ? "Now (upfront)" : "After year " + t + (t === N ? " (incl. residual value)" : ""); tip.appendChild(h);
    for (const s of data.series) {
      const row = document.createElement("div"); row.className = "tip-row";
      const key = document.createElement("span"); key.className = "tip-key"; key.style.borderTopColor = s.color; key.style.borderTopStyle = s.dash ? "dashed" : "solid";
      const val = document.createElement("strong"); val.textContent = money(s.values[t]);
      const lab = document.createElement("span"); lab.className = "tip-label"; lab.textContent = s.label + ((s.markers || []).includes(t) && t > 0 ? " · new windows" : "");
      row.append(key, val, lab); tip.appendChild(row);
    }
    tip.hidden = false;
    const left = X(t) + 12, maxLeft = width - 190;
    tip.style.left = Math.max(4, Math.min(left, maxLeft)) + "px";
    tip.style.top = m.top + "px";
  }
  function hide() { cross.setAttribute("visibility", "hidden"); dots.forEach(d => d.setAttribute("visibility", "hidden")); tip.hidden = true; current = null; }
  function fromEvent(e) { const r = svg.getBoundingClientRect(); return ((e.clientX - r.left) * (width / r.width) - m.left) / iw * N; }
  hit.addEventListener("pointermove", e => show(fromEvent(e)));
  hit.addEventListener("pointerdown", e => show(fromEvent(e)));
  hit.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hide(); });
  hit.addEventListener("focus", () => show(current ?? N));
  hit.addEventListener("blur", hide);
  hit.addEventListener("keydown", e => {
    if (e.key === "ArrowRight") { show((current ?? 0) + 1); e.preventDefault(); }
    else if (e.key === "ArrowLeft") { show((current ?? N) - 1); e.preventDefault(); }
    else if (e.key === "Home") { show(0); e.preventDefault(); }
    else if (e.key === "End") { show(N); e.preventDefault(); }
    else if (e.key === "Escape") hide();
  });
}

/** Accessible table view of the same series (every 5 years + final year). */
export function renderTable(host, data) {
  host.textContent = "";
  const table = document.createElement("table");
  table.className = "data-table";
  const head = table.createTHead().insertRow();
  const th0 = document.createElement("th"); th0.textContent = "Year"; head.appendChild(th0);
  for (const s of data.series) { const th = document.createElement("th"); th.textContent = s.label; head.appendChild(th); }
  const body = table.createTBody();
  const years = [];
  for (let t = 0; t <= data.years; t += 5) years.push(t);
  if (years[years.length - 1] !== data.years) years.push(data.years);
  for (const t of years) {
    const r = body.insertRow();
    r.insertCell().textContent = t === 0 ? "Now" : String(t);
    for (const s of data.series) r.insertCell().textContent = money(s.values[t]);
  }
  host.appendChild(table);
}
