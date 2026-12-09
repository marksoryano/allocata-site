/*
 * Repair cost data: ILLUSTRATIVE PLACEHOLDERS, not market data.
 * Each range is a professional repair cost per affected window, in USD.
 * Replace with sourced, dated ranges before production use.
 */
import { placeholder } from "./meta.js";

const UNIT = "USD per affected window (installed, professional)";

export const REPAIR_COSTS = Object.freeze({
  no_window_work: placeholder({
    id: "no_window_work", label: "No window repair needed (household humidity and ventilation measures)",
    low: 0, high: 0, unit: UNIT,
    assumptions: "No window work. The cost of household measures such as running exhaust fans or a dehumidifier is not included."
  }),
  igu_replacement: placeholder({
    id: "igu_replacement", label: "Replace the sealed glass unit, keeping the frame",
    low: 200, high: 600, unit: UNIT,
    assumptions: "Glass-only replacement in a sound frame and sash, same glass type as before. Excludes frame or sash repair."
  }),
  weatherstrip: placeholder({
    id: "weatherstrip", label: "Replace weatherstripping and adjust the sash",
    low: 75, high: 250, unit: UNIT,
    assumptions: "Standard weatherstripping on an operable window; excludes hardware replacement."
  }),
  sealing: placeholder({
    id: "sealing", label: "Reseal frame-to-wall joints and interior trim",
    low: 60, high: 250, unit: UNIT,
    assumptions: "Exterior sealant and interior trim sealing; excludes flashing or wall repairs."
  }),
  hardware: placeholder({
    id: "hardware", label: "Replace a lock, crank or hinge",
    low: 75, high: 250, unit: UNIT,
    assumptions: "Replacement parts available for the window model."
  }),
  sash_balance: placeholder({
    id: "sash_balance", label: "Replace sash balances",
    low: 100, high: 300, unit: UNIT,
    assumptions: "Hung or sliding sash with replaceable balances."
  }),
  adjust_service: placeholder({
    id: "adjust_service", label: "Free, clean and adjust a sticking sash",
    low: 75, high: 250, unit: UNIT,
    assumptions: "No frame distortion or structural damage."
  }),
  leak_reseal: placeholder({
    id: "leak_reseal", label: "Clear drainage paths and reseal the window",
    low: 150, high: 600, unit: UNIT,
    assumptions: "Excludes flashing, siding, wall or interior water-damage repairs, which can cost much more."
  }),
  wood_repair: placeholder({
    id: "wood_repair", label: "Repair localized wood rot and repaint",
    low: 200, high: 800, unit: UNIT,
    assumptions: "Epoxy repair or replacement of a small section; excludes widespread rot."
  }),
  storm_panel: placeholder({
    id: "storm_panel", label: "Add an interior or exterior storm panel",
    low: 150, high: 500, unit: UNIT,
    assumptions: "One storm panel per window; standard rectangular opening."
  })
});

/** How many windows the homeowner says are affected (answer id -> range). */
export const AFFECTED_COUNTS = Object.freeze({
  one: { low: 1, high: 1, label: "1" },
  two_three: { low: 2, high: 3, label: "2–3" },
  four_six: { low: 4, high: 6, label: "4–6" },
  seven_ten: { low: 7, high: 10, label: "7–10" },
  more: { low: 11, high: Infinity, label: "More than 10" },
  unsure: { low: 1, high: Infinity, label: "Not sure" }
});
