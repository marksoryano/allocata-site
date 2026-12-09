/*
 * Data entry schema shared by every data module.
 *
 * Every numeric assumption the app uses is a "data entry" with this shape:
 *   id, label            identifier and plain-English name
 *   low, high            range in `unit` (low <= high)
 *   unit                 unit of measurement, e.g. "USD per window"
 *   geography            where the range is meant to apply
 *   assumptions          what the range includes / excludes
 *   source, sourceUrl    publication the range comes from
 *   updated              publication or last-review date (ISO yyyy-mm-dd)
 *   status               "illustrative" (placeholder) or "validated"
 *
 * In this development build EVERY entry is an illustrative placeholder:
 * source, sourceUrl and updated are null. An entry only counts as validated
 * when status is "validated" AND source, sourceUrl and updated are all set
 * (see isValidated). The UI labels any result that depends on an
 * unvalidated entry as illustrative.
 */

export const STATUS = Object.freeze({ ILLUSTRATIVE: "illustrative", VALIDATED: "validated" });

/** Create an illustrative placeholder entry. Sources are deliberately null. */
export function placeholder(entry) {
  if (!(entry.low <= entry.high)) throw new Error("Data entry " + entry.id + ": low must be <= high");
  return Object.freeze({
    geography: "United States (placeholder, not regionally verified)",
    source: null,
    sourceUrl: null,
    updated: null,
    status: STATUS.ILLUSTRATIVE,
    assumptions: "",
    ...entry,
    // A placeholder can never claim to be validated.
    ...(entry.status === STATUS.VALIDATED ? { status: STATUS.ILLUSTRATIVE } : {})
  });
}

export function isValidated(entry) {
  return !!entry && entry.status === STATUS.VALIDATED && !!entry.source && !!entry.sourceUrl && !!entry.updated;
}

/** Pick a value from an entry: "low", "high" or "mid". */
export function pick(entry, which) {
  if (which === "low") return entry.low;
  if (which === "high") return entry.high;
  return (entry.low + entry.high) / 2;
}

/** True when every entry passed in is validated. */
export function allValidated(entries) {
  return entries.every(isValidated);
}
