/*
 * Analytics wrapper for Window Check.
 *
 * Sends through window.allocataTrack (assets/site.js), which forwards to
 * Plausible (cookieless) and, only with consent, to GA4, and drops any event
 * name or property that isn't on its allowlist.
 *
 * Only coarse, fixed codes are sent: a problem id, an outcome id, and
 * bucketed counts. Never prices, ZIP codes, free text or full project specs.
 * "once" keys make sure each meaningful interaction is recorded once.
 */
const sent = new Set();

export function track(name, props, onceKey) {
  if (onceKey) {
    const key = name + "|" + onceKey;
    if (sent.has(key)) return false;
    sent.add(key);
  }
  if (typeof window.allocataTrack === "function") return window.allocataTrack(name, props || {});
  return false;
}

export function windowsBucket(n) {
  if (n <= 5) return "1_5";
  if (n <= 10) return "6_10";
  if (n <= 20) return "11_20";
  return "21plus";
}

export function groupsBucket(n) {
  return n >= 3 ? "3plus" : String(n);
}
