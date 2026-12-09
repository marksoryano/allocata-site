/*
 * Allocata Media: analytics consent + Google Analytics 4 (gtag.js).
 *
 * - Nothing is loaded from Google until the visitor explicitly accepts.
 * - Advertising storage, ad personalisation and Google signals stay off.
 * - The choice is stored in localStorage and can be changed at any time
 *   through any element with [data-consent-settings].
 * - Phone links with [data-cta-location] send one `phone_click` event per
 *   click (consent granted only). The tel: link itself is never touched.
 * - Only allowlisted parameters are ever sent: no phone numbers, no form or
 *   free-text content, no query parameters other than UTM campaign tags.
 *
 * Plausible Analytics (cookieless) is loaded by the snippet in each page's
 * <head> and runs independently of the GA consent choice. This file sends
 * its custom events: phone_click (with cta_location) and guide_click.
 * Scroll depth is measured natively by Plausible, so it is not sent here.
 */
(function () {
  "use strict";

  var GA_ID = "G-5YCCNQJ1RT";
  var STORE_KEY = "allocata_analytics_consent";
  var UTM_KEY = "allocata_utm";
  var MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000; // ask again after 12 months
  var UTM_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id", "utm_source_platform", "utm_creative_format", "utm_marketing_tactic"];
  var CTA_LOCATIONS = ["hero", "cost_section", "mobile_sticky", "studio_header", "studio_mobile_sticky", "studio_estimate", "studio_report"];

  var w = window, d = document;
  // A page can opt out of Google Analytics and its consent banner with
  // <html data-ga-off> (used on /windows/check/). Plausible still runs.
  var GA_OFF = d.documentElement.hasAttribute("data-ga-off");
  w.dataLayer = w.dataLayer || [];
  function gtag() { w.dataLayer.push(arguments); }
  w.gtag = w.gtag || gtag;

  // Consent defaults: everything denied until the visitor accepts.
  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
    functionality_storage: "denied",
    personalization_storage: "denied",
    security_storage: "granted"
  });
  gtag("set", "ads_data_redaction", true);
  gtag("set", "allow_google_signals", false);
  gtag("set", "allow_ad_personalization_signals", false);

  /* ---------- storage helpers ---------- */
  function readStore(storage, key) {
    try { return JSON.parse(storage.getItem(key)); } catch (e) { return null; }
  }
  function writeStore(storage, key, value) {
    try { storage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function removeStore(storage, key) {
    try { storage.removeItem(key); } catch (e) {}
  }
  function local() { try { return w.localStorage; } catch (e) { return null; } }
  function session() { try { return w.sessionStorage; } catch (e) { return null; } }

  function getChoice() {
    var ls = local(), c = ls && readStore(ls, STORE_KEY);
    if (!c || (c.analytics !== "granted" && c.analytics !== "denied")) return null;
    if (!c.ts || Date.now() - c.ts > MAX_AGE_MS) return null;
    return c.analytics;
  }

  /* ---------- URL sanitising (no PII, keep UTM tags) ---------- */
  // A UTM value that looks like an email address or phone number is never
  // sent: it is replaced with "redacted". (Same rule as the Plausible snippet.)
  var EMAIL_RE = /@/;
  var PHONE_RE = /(^|\D)(\+?1[\s.\-]?)?\(?\d{3}\)?[\s.\-]?\d{3}[\s.\-]?\d{4}(\D|$)/;
  var LOCAL_PHONE_RE = /(^|\D)\d{3}[\s.\-]\d{4}(\D|$)/;
  function safeUtmValue(v) {
    if (EMAIL_RE.test(v) || PHONE_RE.test(v) || LOCAL_PHONE_RE.test(v)) return "redacted";
    return v.slice(0, 100);
  }
  function pickUtm(search) {
    var out = {}, found = false, params;
    try { params = new URLSearchParams(search); } catch (e) { return null; }
    UTM_PARAMS.forEach(function (k) {
      var v = params.get(k);
      if (v) { out[k] = safeUtmValue(v); found = true; }
    });
    return found ? out : null;
  }
  function cleanLocation(utm) {
    var url = location.origin + location.pathname, q = [];
    if (utm) UTM_PARAMS.forEach(function (k) {
      if (utm[k]) q.push(encodeURIComponent(k) + "=" + encodeURIComponent(utm[k]));
    });
    return q.length ? url + "?" + q.join("&") : url;
  }
  function cleanReferrer() {
    if (!d.referrer) return undefined;
    try { var r = new URL(d.referrer); return r.origin + r.pathname; } catch (e) { return undefined; }
  }

  // Campaign tags from the landing URL are kept for this tab only, so that a
  // visitor who accepts on a later page is still attributed to the campaign.
  // They never leave the browser unless analytics is accepted, and are
  // deleted on rejection or when the tab closes.
  var currentUtm = pickUtm(location.search);
  var ss = session();
  if (currentUtm && ss && getChoice() !== "denied") writeStore(ss, UTM_KEY, currentUtm);

  /* ---------- Google Analytics ---------- */
  var loaded = false, state = getChoice();

  function startAnalytics() {
    w["ga-disable-" + GA_ID] = false;
    gtag("consent", "update", { analytics_storage: "granted" });
    if (loaded) return;
    loaded = true;

    var utm = currentUtm || (ss && readStore(ss, UTM_KEY)) || null;
    if (ss) removeStore(ss, UTM_KEY);

    // Set globally so every hit (page_view and phone_click) uses the
    // cleaned page address: path plus UTM tags only.
    var page = { page_location: cleanLocation(utm), page_title: d.title };
    var ref = cleanReferrer();
    if (ref) page.page_referrer = ref;
    gtag("set", page);
    gtag("js", new Date());
    gtag("config", GA_ID, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });

    var s = d.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
    d.head.appendChild(s);
  }

  function deleteGaCookies() {
    var host = location.hostname, parts = host.split("."), domains = ["", host];
    for (var i = 1; i < parts.length - 1; i++) domains.push(parts.slice(i).join("."));
    d.cookie.split(";").forEach(function (c) {
      var name = c.split("=")[0].trim();
      if (name === "_ga" || name.indexOf("_ga_") === 0 || name === "_gid" || name === "_gat") {
        domains.forEach(function (dm) {
          d.cookie = name + "=; Max-Age=0; path=/" + (dm ? "; domain=" + dm : "");
          d.cookie = name + "=; Max-Age=0; path=/" + (dm ? "; domain=." + dm : "");
        });
      }
    });
  }

  function stopAnalytics() {
    w["ga-disable-" + GA_ID] = true;
    gtag("consent", "update", { analytics_storage: "denied" });
    deleteGaCookies();
    if (ss) removeStore(ss, UTM_KEY);
  }

  function setChoice(value) {
    var ls = local();
    if (ls) writeStore(ls, STORE_KEY, { analytics: value, ts: Date.now(), v: 1 });
    state = value;
    if (value === "granted") startAnalytics(); else stopAnalytics();
  }

  // Sends only allowlisted event names and parameter values.
  function track(name, params) {
    if (!loaded || state !== "granted") return;
    gtag("event", name, params);
  }

  // Plausible custom event. props must only ever hold fixed allowlisted values.
  function plausibleEvent(name, props) {
    if (typeof w.plausible !== "function") return;
    try { w.plausible(name, props ? { props: props } : undefined); } catch (e) {}
  }

  /* ---------- phone_click / guide_click ---------- */
  function onPhoneClick(e) {
    var loc = e.currentTarget.getAttribute("data-cta-location");
    if (CTA_LOCATIONS.indexOf(loc) === -1) return;
    // Do not preventDefault: the tel: link opens the dialer as normal.
    track("phone_click", { cta_location: loc });   // GA4, consent only
    plausibleEvent("phone_click", { cta_location: loc }); // Plausible, cookieless
  }
  /* ---------- events for interactive tools (e.g. /windows/check/) ----------
   * window.allocataTrack(name, props) sends an allowlisted event to Plausible
   * (cookieless) and, only with consent, to GA4. Only listed property keys are
   * kept, and every value must be a short lowercase code: user-entered text,
   * ZIP codes, prices and project details can never pass this filter. */
  var APP_EVENTS = {
    problem_selected: { problem: 1 },
    assessment_started: { problem: 1 },
    assessment_completed: { problem: 1, outcome: 1 },
    project_configured: { groups: 1, windows: 1 },
    window_group_added: { method: 1 },
    estimate_customized: {},
    economic_simulator_used: {},
    report_viewed: { problem: 1 },
    phone_click: { cta_location: 1 }
  };
  var SAFE_VALUE = /^[a-z0-9_]{1,40}$/;
  w.allocataTrack = function (name, props) {
    if (!Object.prototype.hasOwnProperty.call(APP_EVENTS, name)) return false;
    var allowed = APP_EVENTS[name], clean = {}, n = 0;
    if (props) for (var k in props) {
      if (Object.prototype.hasOwnProperty.call(allowed, k) && typeof props[k] === "string" && SAFE_VALUE.test(props[k])) { clean[k] = props[k]; n++; }
    }
    if (name === "phone_click" && CTA_LOCATIONS.indexOf(clean.cta_location) === -1) return false;
    track(name, clean);
    plausibleEvent(name, n ? clean : undefined);
    return true;
  };

  function onGuideClick() {
    plausibleEvent("guide_click");
  }

  /* ---------- consent banner ---------- */
  var CSS =
    ".ac-banner{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:30;max-width:560px;margin:0 auto;background:var(--paper,#f7f6f0);color:var(--ink,#182a29);border:1px solid var(--line,#d8ded5);border-radius:14px;box-shadow:0 12px 36px rgba(24,42,41,.18);padding:18px 20px;font-size:15px;line-height:1.55;transition:bottom .25s}" +
    ".ac-banner[hidden]{display:none}" +
    ".ac-banner p{margin:0 0 14px;max-width:none;color:var(--muted,#596762);font-size:15px}" +
    ".ac-banner p strong{color:var(--ink,#182a29)}" +
    ".ac-banner a{color:var(--ink,#182a29)}" +
    ".ac-actions{display:flex;gap:10px}" +
    ".ac-actions button{flex:1 1 0;min-height:46px;font:inherit;font-weight:600;font-size:15px;color:#fff;background:var(--ink,#182a29);border:2px solid var(--ink,#182a29);border-radius:10px;padding:10px 16px;cursor:pointer}" +
    ".ac-actions button:hover{opacity:.9}" +
    ".ac-actions button:focus-visible,.ac-link:focus-visible{outline:2px solid #69865c;outline-offset:3px}" +
    ".ac-link{font:inherit;color:inherit;background:none;border:0;padding:0;text-decoration:underline;cursor:pointer}" +
    "@media (max-width:767px){body:has(#callbar.show) .ac-banner{bottom:calc(88px + env(safe-area-inset-bottom,0px))}}" +
    "@media print{.ac-banner{display:none!important}}";

  var banner, returnFocus;

  function buildBanner() {
    banner = d.createElement("section");
    banner.className = "ac-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Analytics choice");
    banner.hidden = true;
    banner.innerHTML =
      '<p><strong>Can we use Google Analytics?</strong> With your permission, we use it to count visits and calls started from our pages, so we can improve them. It stays off unless you accept, and advertising features are turned off. We also count visits with Plausible Analytics, which uses no cookies. <a href="/privacy.html#analytics">Privacy policy</a></p>' +
      '<div class="ac-actions"><button type="button" data-choice="denied">Reject</button><button type="button" data-choice="granted">Accept</button></div>';
    banner.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-choice]");
      if (!b) return;
      setChoice(b.getAttribute("data-choice"));
      hideBanner();
    });
    d.body.appendChild(banner);
  }

  function showBanner(focus) {
    if (!banner) buildBanner();
    banner.hidden = false;
    if (focus) banner.querySelector("button").focus();
  }
  function hideBanner() {
    banner.hidden = true;
    if (returnFocus) { returnFocus.focus(); returnFocus = null; }
  }

  /* ---------- init ---------- */
  var choice = getChoice();
  if (choice === "granted" && !GA_OFF) startAnalytics();
  else w["ga-disable-" + GA_ID] = true;

  function init() {
    var st = d.createElement("style");
    st.textContent = CSS;
    d.head.appendChild(st);

    var links = d.querySelectorAll("a[href^='tel:'][data-cta-location]");
    for (var i = 0; i < links.length; i++) links[i].addEventListener("click", onPhoneClick);
    var guides = d.querySelectorAll("[data-guide-cta]");
    for (var j = 0; j < guides.length; j++) guides[j].addEventListener("click", onGuideClick);

    d.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-consent-settings]");
      if (!t || GA_OFF) return;
      e.preventDefault();
      returnFocus = t;
      showBanner(true);
    });

    if (!choice && !GA_OFF) showBanner(false);
  }

  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", init);
  else init();
})();
