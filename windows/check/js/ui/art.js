/*
 * Responsive SVG window illustrations, generated from a window spec.
 * windowSVG({ style, frame, glass, size, problem, label }) -> SVG string
 * All shapes are original, drawn in code; no external images.
 */

let uid = 0;

const FRAME_COLORS = {
  vinyl: { fill: "#fbfaf6", stroke: "#c4bdae", sash: "#f6f4ee" },
  wood: { fill: "#a9764f", stroke: "#7a5236", sash: "#b5825a" },
  fiberglass: { fill: "#566a61", stroke: "#3d4c45", sash: "#5f736a" },
  aluminum: { fill: "#c5c9c7", stroke: "#8f9593", sash: "#cfd3d1" },
  unsure: { fill: "#ebe6da", stroke: "#b9b2a3", sash: "#efebe1", dashed: true }
};

const SIZE_DIMS = { small: [78, 98], standard: [100, 124], large: [122, 140] };

function dims(style, size) {
  let [w, h] = SIZE_DIMS[size] || SIZE_DIMS.standard;
  if (style === "sliding") { w *= 1.4; h *= 0.78; }
  if (style === "picture") { w *= 1.45; h *= 0.82; }
  return [Math.min(206, Math.round(w)), Math.min(144, Math.round(h))];
}

function panesOf(glass) {
  if (glass === "single") return 1;
  if (glass === "triple") return 3;
  if (glass === "unsure") return 0;
  return 2;
}

/** Glass rectangle with reflections and pane-edge lines. */
function glassRect(x, y, w, h, id, panes) {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#g${id})"/>`;
  s += `<path d="M${x + w * 0.12} ${y + h * 0.55} L${x + w * 0.5} ${y + h * 0.12} M${x + w * 0.2} ${y + h * 0.72} L${x + w * 0.7} ${y + h * 0.16}" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round" clip-path="url(#c${id}-${Math.round(x)}-${Math.round(y)})"/>`;
  s += `<clipPath id="c${id}-${Math.round(x)}-${Math.round(y)}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>`;
  for (let i = 1; i < panes; i++) {
    const o = i * 2.6;
    s += `<rect x="${x + o}" y="${y + o}" width="${w - 2 * o}" height="${h - 2 * o}" fill="none" stroke="#ffffff" stroke-opacity=".8" stroke-width=".9"/>`;
  }
  return s;
}

function sash(x, y, w, h, c, id, panes, rail = 6) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${c.sash}" stroke="${c.stroke}" stroke-width="1.2"/>` +
    glassRect(x + rail, y + rail, w - 2 * rail, h - 2 * rail, id, panes);
}

function body(style, x, y, w, h, c, id, panes) {
  const f = style === "picture" ? 9 : 7;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.5"${c.dashed ? ' stroke-dasharray="4 3"' : ""}/>`;
  const ix = x + f, iy = y + f, iw = w - 2 * f, ih = h - 2 * f;
  if (style === "double_hung") {
    const half = ih / 2;
    s += sash(ix, iy, iw, half + 3, c, id, panes, 6);
    s += sash(ix, iy + half - 3, iw, half + 3, c, id, panes, 6);
    s += `<rect x="${ix}" y="${iy + half - 3}" width="${iw}" height="7" fill="${c.sash}" stroke="${c.stroke}" stroke-width="1"/>`;
    s += `<rect x="${x + w / 2 - 6}" y="${iy + half - 2}" width="12" height="5" rx="1.5" fill="#8a8f8b"/>`;
    s += `<path d="M${x + w * 0.3} ${iy + ih - 2} v3 h8 v-3 M${x + w * 0.7 - 8} ${iy + ih - 2} v3 h8 v-3" stroke="#8a8f8b" stroke-width="1.4" fill="none"/>`;
  } else if (style === "casement") {
    s += sash(ix, iy, iw, ih, c, id, panes, 6);
    s += `<path d="M${ix + iw - 8} ${iy + 8} L${ix + 8} ${iy + ih / 2} L${ix + iw - 8} ${iy + ih - 8}" stroke="#56707a" stroke-opacity=".65" stroke-width="1.2" stroke-dasharray="4 3" fill="none"/>`;
    s += `<rect x="${ix - 2}" y="${iy + 12}" width="4" height="10" rx="1" fill="#8a8f8b"/><rect x="${ix - 2}" y="${iy + ih - 22}" width="4" height="10" rx="1" fill="#8a8f8b"/>`;
    s += `<circle cx="${ix + iw - 12}" cy="${y + h - 4}" r="3" fill="#8a8f8b"/><path d="M${ix + iw - 12} ${y + h - 4} l9 4" stroke="#8a8f8b" stroke-width="2.2" stroke-linecap="round"/>`;
  } else if (style === "sliding") {
    const half = iw / 2;
    s += sash(ix, iy, half + 3, ih, c, id, panes, 6);
    s += sash(ix + half - 3, iy, half + 3, ih, c, id, panes, 6);
    s += `<rect x="${ix + half - 3}" y="${iy}" width="7" height="${ih}" fill="${c.sash}" stroke="${c.stroke}" stroke-width="1"/>`;
    const ay = iy + ih / 2, ax = ix + half + half / 2;
    s += `<path d="M${ax - 14} ${ay} H${ax + 14} M${ax - 9} ${ay - 5} L${ax - 14} ${ay} L${ax - 9} ${ay + 5} M${ax + 9} ${ay - 5} L${ax + 14} ${ay} L${ax + 9} ${ay + 5}" stroke="#56707a" stroke-opacity=".7" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    s += `<rect x="${ix + half + 6}" y="${ay - 8}" width="3" height="16" rx="1" fill="#8a8f8b"/>`;
  } else {
    s += `<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="${c.sash}" stroke="${c.stroke}" stroke-width="1"/>`;
    s += glassRect(ix + 3, iy + 3, iw - 6, ih - 6, id, panes);
  }
  return s;
}

/* Problem overlays, drawn relative to the window box. */
function overlay(problem, x, y, w, h, id) {
  const gx = x + 14, gy = y + 14, gw = w - 28, gh = h - 28;
  switch (problem) {
    case "foggy_glass":
      return `<g class="fx-fog" filter="url(#b${id})" opacity=".85"><ellipse cx="${gx + gw * 0.35}" cy="${gy + gh * 0.4}" rx="${gw * 0.32}" ry="${gh * 0.2}" fill="#fff"/><ellipse cx="${gx + gw * 0.65}" cy="${gy + gh * 0.65}" rx="${gw * 0.3}" ry="${gh * 0.18}" fill="#fff"/><ellipse cx="${gx + gw * 0.5}" cy="${gy + gh * 0.85}" rx="${gw * 0.4}" ry="${gh * 0.1}" fill="#fff"/></g>` +
        `<g fill="#ffffff" fill-opacity=".95">${[0.2, 0.42, 0.6, 0.78, 0.33, 0.7].map((p, i) => `<circle cx="${gx + gw * p}" cy="${gy + gh * (0.55 + (i % 3) * 0.12)}" r="${1.4 + (i % 2)}"/>`).join("")}</g>`;
    case "cold_drafts":
      return `<g class="fx-draft" fill="none" stroke="#3f7fa6" stroke-width="2.4" stroke-linecap="round">${[0.28, 0.5, 0.72].map(p => {
        const yy = y + h * p;
        return `<path d="M${x - 26} ${yy} q8 -6 16 0 t16 0 t16 0"/><path d="M${x + 16} ${yy - 4} l6 4 -6 4"/>`;
      }).join("")}</g>`;
    case "water_leaks":
      return `<path d="M${x + 6} ${y + h + 9} h${w * 0.5} v20 q-${w * 0.25} 8 -${w * 0.5} 0z" fill="#c9b591" opacity=".45"/>` +
        `<g class="fx-drip" fill="#3f86b5">${[0.18, 0.34].map((p, i) => `<path d="M${x + w * p} ${y + h + 12 + i * 9} q-4 7 0 9 q4 -2 0 -9z"/>`).join("")}</g>` +
        `<ellipse cx="${x + w * 0.26}" cy="${y + h + 34}" rx="${w * 0.2}" ry="3.5" fill="#3f86b5" opacity=".45"/>`;
    case "damaged_frames":
      return `<g><path d="M${x} ${y + h - 30} q6 6 2 14 q7 3 4 16 h-6z" fill="#5d3f2a" opacity=".85"/><path d="M${x + w * 0.55} ${y + h + 1} q6 -5 14 -1 q5 5 14 0 v8 h-28z" fill="#5d3f2a" opacity=".8"/>` +
        `<path d="M${x + 4} ${y + h - 44} l5 6 -3 7 5 6" stroke="#4a3120" stroke-width="1.4" fill="none"/><path d="M${x + w * 0.35} ${y + h + 4} l6 -3 4 4 6 -3" stroke="#4a3120" stroke-width="1.3" fill="none"/></g>`;
    case "hard_to_operate":
      return `<g stroke="#a8622e" stroke-width="2.6" stroke-linecap="round" fill="none"><path d="M${x + w / 2} ${y + h * 0.86} V${y + h * 0.6}"/><path d="M${x + w / 2 - 7} ${y + h * 0.67} L${x + w / 2} ${y + h * 0.6} L${x + w / 2 + 7} ${y + h * 0.67}"/><path d="M${x + w / 2 - 12} ${y + h * 0.54} H${x + w / 2 + 12}"/></g>` +
        `<g stroke="#a8622e" stroke-width="2" stroke-linecap="round"><path d="M${x - 8} ${y + h * 0.7} h6 M${x - 9} ${y + h * 0.76} h6"/><path d="M${x + w + 2} ${y + h * 0.7} h6 M${x + w + 3} ${y + h * 0.76} h6"/></g>`;
    case "poor_insulation":
      return `<rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" fill="#7fb2d4" opacity=".28"/>` +
        `<g class="fx-heat" fill="none" stroke="#c46f35" stroke-width="2.2" stroke-linecap="round" opacity=".85">${[0.3, 0.55, 0.8].map(p => `<path d="M${x + w * 0.35} ${y + h * p} q6 -6 12 0 t12 0 t12 0 t12 0"/>`).join("")}</g>` +
        `<g transform="translate(${x + w + 12} ${y + h * 0.35})"><rect x="-4" y="0" width="8" height="38" rx="4" fill="#fff" stroke="#8a8f8b"/><circle cx="0" cy="44" r="7" fill="#5f9bc4" stroke="#8a8f8b"/><rect x="-1.6" y="22" width="3.2" height="20" fill="#5f9bc4"/></g>`;
    default:
      return "";
  }
}

/**
 * Build an SVG window illustration.
 * opts: { style, frame, glass, size, problem, label, compact }
 */
export function windowSVG(opts = {}) {
  const id = ++uid;
  const style = opts.style || "double_hung";
  const frame = FRAME_COLORS[opts.frame] ? opts.frame : "vinyl";
  const c = FRAME_COLORS[frame];
  const panes = panesOf(opts.glass || "double");
  const [w, h] = dims(style, opts.size || "standard");
  const VW = 240, VH = 180;
  const x = (VW - w) / 2, y = Math.max(10, (VH - 26 - h) / 2);
  const lowE = opts.glass === "double_lowe" || opts.glass === "triple";
  const label = opts.label || "Window illustration";
  return `<svg class="win-svg" viewBox="0 0 ${VW} ${VH}" role="img" aria-label="${label.replace(/"/g, "&quot;")}" preserveAspectRatio="xMidYMid meet">
<defs>
<linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lowE ? "#cfe3dc" : "#d3e6ee"}"/><stop offset="1" stop-color="${lowE ? "#eaf3ee" : "#eef5f4"}"/></linearGradient>
<linearGradient id="w${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4efe5"/><stop offset="1" stop-color="#ebe3d5"/></linearGradient>
<filter id="b${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>
<rect width="${VW}" height="${VH}" rx="14" fill="url(#w${id})"/>
<ellipse cx="${VW / 2}" cy="${y + h + 16}" rx="${w * 0.62}" ry="5" fill="#d9cfbe" opacity=".7"/>
${body(style, x, y, w, h, c, id, panes)}
<rect x="${x - 8}" y="${y + h - 1}" width="${w + 16}" height="8" rx="2" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.2"/>
${overlay(opts.problem, x, y, w, h, id)}
${panes === 0 && !opts.problem ? `<text x="${VW / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#6b7570">glass type?</text>` : ""}
</svg>`;
}

/** Small icon for a window style (used in chips). */
export function styleIcon(style) {
  const s = "#4f6a49";
  const frame = `<rect x="3" y="3" width="26" height="26" rx="2" fill="none" stroke="${s}" stroke-width="2"/>`;
  const inner = {
    double_hung: `<path d="M3 16 H29" stroke="${s}" stroke-width="2.4"/>`,
    casement: `<path d="M26 6 L7 16 L26 26" stroke="${s}" stroke-width="1.4" stroke-dasharray="3 2" fill="none"/>`,
    sliding: `<path d="M16 3 V29" stroke="${s}" stroke-width="2.4"/><path d="M19 16 h6 m-2 -2 l2 2 -2 2" stroke="${s}" stroke-width="1.4" fill="none"/>`,
    picture: `<rect x="7" y="7" width="18" height="18" fill="none" stroke="${s}" stroke-width="1" opacity=".6"/>`
  }[style] || "";
  return `<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">${frame}${inner}</svg>`;
}
