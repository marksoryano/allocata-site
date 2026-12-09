/*
 * Replacement cost data: ILLUSTRATIVE PLACEHOLDERS, not market data.
 *
 * Model: per-window installed cost = base(size) x style x frame x glass x
 * installation, applied separately to the low and high ends. The baseline is
 * a vinyl double-hung window with double-pane low-E glass, insert
 * installation. Replace with sourced, dated ranges before production use.
 */
import { placeholder } from "./meta.js";

const BASE_UNIT = "USD per window, installed (baseline: vinyl double-hung, double-pane low-E, insert)";
const MULT_UNIT = "multiplier on the baseline cost";

export const SIZES = Object.freeze({
  small: { id: "small", label: "Small", hint: "about 2 × 3 ft" },
  standard: { id: "standard", label: "Standard", hint: "about 3 × 4–5 ft" },
  large: { id: "large", label: "Large", hint: "bigger than 3 × 5 ft" }
});

export const STYLES = Object.freeze({
  double_hung: { id: "double_hung", label: "Double-hung" },
  casement: { id: "casement", label: "Casement" },
  sliding: { id: "sliding", label: "Sliding" },
  picture: { id: "picture", label: "Picture" }
});

export const FRAMES = Object.freeze({
  vinyl: { id: "vinyl", label: "Vinyl" },
  wood: { id: "wood", label: "Wood" },
  fiberglass: { id: "fiberglass", label: "Fiberglass" }
});

export const GLASS = Object.freeze({
  double: { id: "double", label: "Double-pane", panes: 2, lowE: false },
  double_lowe: { id: "double_lowe", label: "Double-pane low-E", panes: 2, lowE: true },
  triple: { id: "triple", label: "Triple-pane low-E", panes: 3, lowE: true }
});

export const INSTALLS = Object.freeze({
  insert: { id: "insert", label: "Insert", hint: "New window fits inside the existing frame" },
  full_frame: { id: "full_frame", label: "Full-frame", hint: "Old frame removed down to the rough opening" }
});

export const BASE_COST = Object.freeze({
  small: placeholder({ id: "base_small", label: "Baseline small window", low: 400, high: 750, unit: BASE_UNIT }),
  standard: placeholder({ id: "base_standard", label: "Baseline standard window", low: 550, high: 1000, unit: BASE_UNIT }),
  large: placeholder({ id: "base_large", label: "Baseline large window", low: 850, high: 1600, unit: BASE_UNIT })
});

export const STYLE_FACTOR = Object.freeze({
  double_hung: placeholder({ id: "style_double_hung", label: "Double-hung", low: 1, high: 1, unit: MULT_UNIT }),
  casement: placeholder({ id: "style_casement", label: "Casement", low: 1.1, high: 1.25, unit: MULT_UNIT }),
  sliding: placeholder({ id: "style_sliding", label: "Sliding", low: 0.9, high: 1.0, unit: MULT_UNIT }),
  picture: placeholder({ id: "style_picture", label: "Picture", low: 0.85, high: 1.0, unit: MULT_UNIT })
});

export const FRAME_FACTOR = Object.freeze({
  vinyl: placeholder({ id: "frame_vinyl", label: "Vinyl frame", low: 1, high: 1, unit: MULT_UNIT }),
  fiberglass: placeholder({ id: "frame_fiberglass", label: "Fiberglass frame", low: 1.3, high: 1.5, unit: MULT_UNIT }),
  wood: placeholder({ id: "frame_wood", label: "Wood frame", low: 1.5, high: 1.9, unit: MULT_UNIT })
});

export const GLASS_FACTOR = Object.freeze({
  double: placeholder({ id: "glass_double", label: "Double-pane (clear)", low: 0.92, high: 0.97, unit: MULT_UNIT }),
  double_lowe: placeholder({ id: "glass_double_lowe", label: "Double-pane low-E", low: 1, high: 1, unit: MULT_UNIT }),
  triple: placeholder({ id: "glass_triple", label: "Triple-pane low-E", low: 1.15, high: 1.35, unit: MULT_UNIT })
});

export const INSTALL_FACTOR = Object.freeze({
  insert: placeholder({ id: "install_insert", label: "Insert installation", low: 1, high: 1, unit: MULT_UNIT }),
  full_frame: placeholder({ id: "install_full_frame", label: "Full-frame installation", low: 1.25, high: 1.5, unit: MULT_UNIT,
    assumptions: "Excludes repair of rotted framing or wall damage found when the old frame is removed." })
});
