/*
 * Energy assumptions: ILLUSTRATIVE PLACEHOLDERS.
 *
 * Two heat-loss paths are modelled separately:
 *   conduction   through glass and frame:  U x area x HDD x 24 h
 *   air leakage  around sash and frame:    1.08 x CFM x HDD x 24 h
 * (1.08 = 60 min/h x 0.075 lb/ft3 x 0.24 Btu/lb.F, the usual sensible-heat
 *  factor for air at standard conditions.)
 *
 * The numeric ranges below are placeholders for demonstration. Before
 * production, replace U-factors with sourced values (e.g. NFRC ratings for
 * the product types offered), prices with dated regional energy prices, and
 * climate presets with a sourced degree-day dataset.
 */
import { placeholder } from "./meta.js";

const U_UNIT = "Btu/h·ft²·°F (whole-window U-factor)";

/** Existing windows: U-factor by glass type. */
export const EXISTING_U = Object.freeze({
  single: placeholder({ id: "u_existing_single", label: "Single-pane", low: 0.9, high: 1.2, unit: U_UNIT }),
  double: placeholder({ id: "u_existing_double", label: "Double-pane (older, assumed clear glass)", low: 0.45, high: 0.6, unit: U_UNIT }),
  triple: placeholder({ id: "u_existing_triple", label: "Triple-pane", low: 0.18, high: 0.3, unit: U_UNIT })
});

/** Proposed replacement windows: U-factor by glass option. */
export const PROPOSED_U = Object.freeze({
  double: placeholder({ id: "u_new_double", label: "Double-pane (clear)", low: 0.45, high: 0.55, unit: U_UNIT }),
  double_lowe: placeholder({ id: "u_new_double_lowe", label: "Double-pane low-E", low: 0.27, high: 0.35, unit: U_UNIT }),
  triple: placeholder({ id: "u_new_triple", label: "Triple-pane low-E", low: 0.17, high: 0.24, unit: U_UNIT })
});

/** Window area by size category (ft²). */
export const AREA = Object.freeze({
  small: placeholder({ id: "area_small", label: "Small window area", low: 5, high: 7, unit: "ft²" }),
  standard: placeholder({ id: "area_standard", label: "Standard window area", low: 10, high: 15, unit: "ft²" }),
  large: placeholder({ id: "area_large", label: "Large window area", low: 18, high: 28, unit: "ft²" })
});

/**
 * Average air leakage per window during the heating season, by how drafty the
 * homeowner says the windows are (CFM = cubic feet per minute). Very
 * uncertain: real leakage depends on wind, temperature difference, house
 * pressure and installation, and should be measured (e.g. blower-door test).
 */
export const AIR_LEAKAGE = Object.freeze({
  tight: placeholder({ id: "leak_tight", label: "Not noticeably drafty", low: 0.3, high: 1, unit: "CFM per window (heating-season average)" }),
  some: placeholder({ id: "leak_some", label: "Some drafts", low: 1, high: 3, unit: "CFM per window (heating-season average)" }),
  very: placeholder({ id: "leak_very", label: "Very drafty", low: 3, high: 8, unit: "CFM per window (heating-season average)" })
});

/** Heating systems: energy content per billing unit and seasonal efficiency. */
export const HEATING = Object.freeze({
  gas: {
    id: "gas", label: "Natural gas furnace or boiler", unit: "therm", btuPerUnit: 100000,
    efficiency: placeholder({ id: "eff_gas", label: "Gas seasonal efficiency", low: 0.8, high: 0.95, unit: "fraction" }),
    price: placeholder({ id: "price_gas", label: "Natural gas price", low: 1.1, high: 1.9, unit: "USD per therm" }),
    priceMax: 6, priceStep: 0.05
  },
  propane: {
    id: "propane", label: "Propane furnace or boiler", unit: "gallon", btuPerUnit: 91500,
    efficiency: placeholder({ id: "eff_propane", label: "Propane seasonal efficiency", low: 0.8, high: 0.95, unit: "fraction" }),
    price: placeholder({ id: "price_propane", label: "Propane price", low: 2.2, high: 3.4, unit: "USD per gallon" }),
    priceMax: 8, priceStep: 0.05
  },
  oil: {
    id: "oil", label: "Heating oil", unit: "gallon", btuPerUnit: 138500,
    efficiency: placeholder({ id: "eff_oil", label: "Oil seasonal efficiency", low: 0.78, high: 0.9, unit: "fraction" }),
    price: placeholder({ id: "price_oil", label: "Heating oil price", low: 3.2, high: 4.8, unit: "USD per gallon" }),
    priceMax: 10, priceStep: 0.05
  },
  electric: {
    id: "electric", label: "Electric baseboard or furnace", unit: "kWh", btuPerUnit: 3412,
    efficiency: placeholder({ id: "eff_electric", label: "Electric resistance efficiency", low: 1, high: 1, unit: "fraction" }),
    price: placeholder({ id: "price_electric", label: "Electricity price", low: 0.13, high: 0.22, unit: "USD per kWh" }),
    priceMax: 0.8, priceStep: 0.01
  },
  heat_pump: {
    id: "heat_pump", label: "Heat pump", unit: "kWh", btuPerUnit: 3412,
    efficiency: placeholder({ id: "eff_heat_pump", label: "Heat pump seasonal COP", low: 2, high: 3.5, unit: "coefficient of performance" }),
    price: placeholder({ id: "price_heat_pump", label: "Electricity price", low: 0.13, high: 0.22, unit: "USD per kWh" }),
    priceMax: 0.8, priceStep: 0.01
  }
});

/** Heating degree-day presets (base 65 °F). Placeholder round numbers. */
export const CLIMATES = Object.freeze({
  mild: placeholder({ id: "hdd_mild", label: "Mild winters", low: 1500, high: 2500, unit: "°F·days per year (HDD65)" }),
  moderate: placeholder({ id: "hdd_moderate", label: "Moderate winters", low: 3500, high: 5500, unit: "°F·days per year (HDD65)" }),
  cold: placeholder({ id: "hdd_cold", label: "Cold winters", low: 5500, high: 7500, unit: "°F·days per year (HDD65)" }),
  very_cold: placeholder({ id: "hdd_very_cold", label: "Very cold winters", low: 7500, high: 9500, unit: "°F·days per year (HDD65)" })
});

/**
 * How a storm panel changes the conductive U-factor of the existing window
 * (multiplier). Placeholder; depends heavily on the panel and the window.
 */
export const STORM_PANEL_U_FACTOR = placeholder({
  id: "storm_panel_u", label: "U-factor multiplier with a storm panel added",
  low: 0.5, high: 0.75, unit: "multiplier on existing U-factor"
});

export const SENSIBLE_HEAT_FACTOR = 1.08; // Btu/h per CFM per °F (physics constant at standard air)
