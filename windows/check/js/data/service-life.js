/*
 * Service life and maintenance assumptions: ILLUSTRATIVE PLACEHOLDERS.
 * Replace with sourced, dated ranges before production use.
 */
import { placeholder } from "./meta.js";

/** Expected service life of a new window, by frame material (years). */
export const NEW_WINDOW_LIFE = Object.freeze({
  vinyl: placeholder({ id: "life_vinyl", label: "New vinyl window", low: 20, high: 30, unit: "years",
    assumptions: "Typical use and installation; actual life varies with climate, exposure and product." }),
  wood: placeholder({ id: "life_wood", label: "New wood window", low: 20, high: 40, unit: "years",
    assumptions: "Assumes regular painting or finishing." }),
  fiberglass: placeholder({ id: "life_fiberglass", label: "New fiberglass window", low: 25, high: 40, unit: "years" })
});

/** Remaining service life of the existing windows after a repair (years). */
export const REMAINING_LIFE_AFTER_REPAIR = placeholder({
  id: "life_after_repair", label: "Remaining life of the existing windows after repair",
  low: 5, high: 15, unit: "years",
  assumptions: "Depends heavily on the age and condition of the existing windows; an inspection is needed for a meaningful figure."
});

/** Annual maintenance per window, by frame material (USD per window per year). */
export const MAINTENANCE = Object.freeze({
  wood: placeholder({ id: "maint_wood", label: "Wood frame upkeep", low: 15, high: 60, unit: "USD per window per year",
    assumptions: "Periodic painting, finishing and sealing, averaged per year. Excludes cleaning." }),
  vinyl: placeholder({ id: "maint_vinyl", label: "Vinyl frame upkeep", low: 0, high: 10, unit: "USD per window per year",
    assumptions: "Occasional sealant and hardware upkeep. Excludes cleaning." }),
  fiberglass: placeholder({ id: "maint_fiberglass", label: "Fiberglass frame upkeep", low: 0, high: 15, unit: "USD per window per year",
    assumptions: "Occasional sealant, hardware and optional repainting. Excludes cleaning." }),
  aluminum: placeholder({ id: "maint_aluminum", label: "Aluminum frame upkeep", low: 0, high: 10, unit: "USD per window per year",
    assumptions: "Occasional sealant and hardware upkeep. Excludes cleaning." })
});
