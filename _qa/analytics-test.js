#!/usr/bin/env node
/*
 * Analytics regression tests for allocatamedia.com (Plausible).
 *
 *   node _qa/analytics-test.js          Local: serves this repository at http://allocata.test/
 *                                       and intercepts Plausible's event endpoint. Nothing is sent.
 *   node _qa/analytics-test.js --live   Production: real events to Plausible, every one tagged
 *                                       utm_source=tracking_test&utm_campaign=qa_regression
 *                                       so they can be filtered out of campaign reports.
 *
 * What it checks
 *   1. transformRequest (copied from each page): identical on every page, never drops an event,
 *      never sends anything unsanitised (other query parameters, fragments, referrer queries,
 *      email- or phone-like UTM values), including fuzzed inputs.
 *   2. Every page view and custom event: exact sanitised URL (campaign attribution), allowed
 *      properties only, sent once, and - in --live mode - ACCEPTED by Plausible. A response
 *      that is not 2xx, or carries X-Plausible-Dropped, counts as a rejection and fails the run.
 *   3. --live only: a negative control (an event Plausible is known to drop) proves the
 *      rejection detector works.
 *   4. No Google requests without consent, no JS errors, preconnect hints present.
 *
 * Headless Chromium announces "HeadlessChrome" in Sec-CH-UA and Plausible drops it as a bot,
 * as it does a user agent that disagrees with its client hint. Chromium runs therefore play the
 * Facebook in-app browser on Android (FB_IAB user agent + Android WebView client hint), which is
 * also the paid traffic being measured. Plausible also ignores navigator.webdriver; the tests
 * override it so delivery can be measured.
 *
 * Setup: cd _qa && npm install   (Playwright browsers: npx playwright install chromium webkit)
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { chromium, webkit, devices } = require("playwright");

const LIVE = process.argv.includes("--live");
const ROOT = path.resolve(__dirname, "..");
const BASE = LIVE ? "https://allocatamedia.com" : "http://allocata.test";
const RUN = Date.now().toString(36).slice(-5);
const TAG = (content) => `utm_source=tracking_test&utm_medium=qa&utm_campaign=qa_regression&utm_content=${content}`;
const JUNK = "&fbclid=QAfbclid123&gclid=QAgclid&email=qa%40example.com&utm_id=999#problem";
const PAGES = ["index.html", "privacy.html", "windows/index.html", "windows/check/index.html"];
const CTA_LOCATIONS = ["hero", "cost_section", "mobile_sticky", "studio_header", "studio_mobile_sticky", "studio_estimate", "studio_report"];
const EVENT_PROPS = {
  pageview: [],
  problem_selected: ["problem"],
  assessment_started: ["problem"],
  assessment_completed: ["problem", "outcome"],
  project_configured: ["groups", "windows"],
  window_group_added: ["method"],
  estimate_customized: [],
  economic_simulator_used: [],
  report_viewed: ["problem"],
  phone_click: ["cta_location"],
  engagement: []
};

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) pass++; else fail++;
  console.log((ok ? "PASS " : "FAIL ") + name + (!ok && detail !== undefined ? "  -- " + (typeof detail === "string" ? detail : JSON.stringify(detail)) : ""));
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ */
/* 1. transformRequest unit tests                                      */
/* ------------------------------------------------------------------ */
function extractTransform(html) {
  html = html.replace(/\r\n/g, "\n");
  const a = html.indexOf("transformRequest: function (p) {");
  if (a < 0) return null;
  const start = a + "transformRequest: ".length;
  // The function ends at the first line that is exactly four spaces and "}".
  const end = html.indexOf("\n    }\n", start);
  return html.slice(start, end + 6).trim();
}

function unitTests() {
  console.log("\n== transformRequest");
  const sources = PAGES.map((p) => extractTransform(fs.readFileSync(path.join(ROOT, p), "utf8")));
  check("transformRequest found on every page with Plausible", sources.every(Boolean), PAGES.filter((p, i) => !sources[i]));
  check("transformRequest identical on every page", new Set(sources).size === 1);
  const ctx = vm.createContext({ URL, location: { origin: "https://allocatamedia.com", pathname: "/windows/check/" } });
  const tr = vm.runInContext("(" + sources[0] + ")", ctx);
  const T = (p) => tr(Object.assign({ n: "pageview", d: "allocatamedia.com", v: 37 }, p));
  const U = "https://allocatamedia.com/windows/check/";
  const CAMPAIGN = "utm_source=facebook&utm_medium=paid_social&utm_campaign=windows&utm_content=ugc_video_01";

  let o = T({ u: U + "?" + CAMPAIGN, r: null });
  check("campaign URL keeps all UTM tags", o && o.u === U + "?" + CAMPAIGN, o);
  o = T({ u: U + "?" + CAMPAIGN + "&fbclid=Iw123&gclid=x&email=a%40b.com&utm_id=9#problem", r: "https://l.facebook.com/l.php?u=https%3A%2F%2Fsecret" });
  check("other query parameters and fragment removed", o && o.u === U + "?" + CAMPAIGN, o);
  check("referrer reduced to site and path", o && o.r === "https://l.facebook.com/l.php", o);
  o = T({ u: U + "?utm_content=ugc_video_01", r: "android-app://com.facebook.katana/" });
  check("non-http referrer (android-app://) sent as empty", o && o.r === null && o.u === U + "?utm_content=ugc_video_01", o);
  o = T({ u: U, r: "not a url" });
  check("unparseable referrer sent as empty, event kept", o && o.r === null && o.u === U, o);
  o = T({ u: "::not a url?email=a@b.com&utm_source=x#frag", r: null });
  check("unparseable page URL falls back to the bare page path only", o && o.u === "https://allocatamedia.com/windows/check/", o);
  const emojiVal = "a".repeat(99) + "\u{1F600}" + "tail";
  o = T({ u: U + "?utm_content=" + encodeURIComponent(emojiVal), r: null });
  const kept = o && new URL(o.u).searchParams.get("utm_content");
  check("emoji at the 100-character limit: event kept, tag cut on a whole character", kept === "a".repeat(99) + "\u{1F600}", o);
  o = T({ u: U + "?utm_content=" + encodeURIComponent("x".repeat(150)), r: null });
  check("long UTM value cut to 100 characters", o && new URL(o.u).searchParams.get("utm_content").length === 100);
  o = T({ u: U + "?utm_source=facebook&utm_content=" + encodeURIComponent("jane.doe@example.com"), r: null });
  check("email-like UTM value redacted", o && o.u === U + "?utm_source=facebook&utm_content=redacted", o);
  o = T({ u: U + "?utm_term=" + encodeURIComponent("(555) 123-4567") + "&utm_content=" + encodeURIComponent("call 555-1234"), r: null });
  check("phone-like UTM values redacted", o && o.u === U + "?utm_term=redacted&utm_content=redacted", o);
  o = T({ u: U + "?UTM_CONTENT=ugc_video_01&utm_content=", r: null });
  check("uppercase or empty UTM keys not sent", o && o.u === U, o);
  o = T({ u: U + "?utm_content=%ED%A0%80bad%E0%A4%A", r: null });
  check("malformed percent-encoding: event kept, value safely re-encoded", o && o.u.startsWith(U) && !/[<>"\s]/.test(o.u), o);
  o = tr({ n: "problem_selected", u: U + "?utm_source=facebook#check", r: null, p: { problem: "foggy_glass" }, d: "allocatamedia.com", v: 37 });
  check("custom event: name and props untouched, URL sanitised", o && o.n === "problem_selected" && o.p.problem === "foggy_glass" && o.u === U + "?utm_source=facebook", o);

  // Fuzz: random page URLs and referrers must never drop the event or leak anything.
  const pieces = ["utm_source=", "utm_content=", "utm_term=", "fbclid=", "email=", "&", "?", "#", "%", "%F0%9F", "@", "555-1234", "a", "Z", " ", "\u{1F600}", "\uD800", "javascript:", "//", "..", "=", "+"];
  const rnd = (n) => Math.floor(Math.random() * n);
  const okU = /^https:\/\/allocatamedia\.com\/[^?#\s]*(\?utm_(source|medium|campaign|term|content)=[^&#\s]*(&utm_(source|medium|campaign|term|content)=[^&#\s]*)*)?$/;
  let bad = null;
  for (let i = 0; i < 3000 && !bad; i++) {
    let q = ""; for (let j = rnd(12); j > 0; j--) q += pieces[rnd(pieces.length)];
    const u = rnd(10) === 0 ? q : U + "?" + q;
    const r = [null, "", "https://m.facebook.com/" + q, "android-app://com.instagram.android/", q][rnd(5)];
    let out;
    try { out = T({ u, r }); } catch (e) { bad = { u, r, threw: String(e) }; break; }
    if (!out) bad = { u, r, out };
    else if (!okU.test(out.u)) bad = { u, r, outU: out.u };
    else if (out.r !== null && (!/^https?:\/\//.test(out.r) || /[?#]/.test(out.r))) bad = { u, r, outR: out.r };
    else {
      // Only UTM keys, and no value that still looks like an email address.
      const sp = new URL(out.u).searchParams;
      if ([...sp.keys()].some((k) => !/^utm_(source|medium|campaign|term|content)$/.test(k)) || [...sp.values()].some((v) => v.includes("@"))) bad = { u, r, outU: out.u };
    }
  }
  check("fuzz (3000 inputs): never drops, never throws, only sanitised URL and referrer", !bad, bad);
}

/* ------------------------------------------------------------------ */
/* 2. Browser tests                                                    */
/* ------------------------------------------------------------------ */
const FB_ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A.240205.004; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/464.0.0.39.109;]";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json", ".txt": "text/plain" };

async function newContext(browser, engine) {
  const device = devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"];
  // Chromium plays the Facebook in-app browser on Android (the paid traffic). Its user agent and
  // client hint must agree (WebView, same version), or Plausible drops the hit as a bot.
  const ctx = await browser.newContext({
    ...device,
    userAgent: engine === "chromium" ? FB_ANDROID_UA : device.userAgent,
    extraHTTPHeaders: engine === "chromium" ? { "sec-ch-ua": '"Chromium";v="124", "Android WebView";v="124", "Not-A.Brand";v="99"' } : undefined
  });
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }); });
  // Never let a tel: link leave the page during tests; the app's own click handlers run first.
  await ctx.addInitScript(() => { window.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest('a[href^="tel:"]'); if (a) e.preventDefault(); }); });
  if (!LIVE) {
    await ctx.route(/^http:\/\/allocata\.test\//, async (route) => {
      let p = decodeURIComponent(new URL(route.request().url()).pathname);
      if (p.endsWith("/")) p += "index.html";
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "not found" });
      route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { "content-type": TYPES[path.extname(f)] || "application/octet-stream" } });
    });
    await ctx.route(/plausible\.io\/api\/event/, (route) => route.fulfill({ status: 202, body: "ok", headers: { "access-control-allow-origin": "*" } }));
  }
  // Never send anything to Google from a test run (the request is still recorded below).
  await ctx.route(/google-analytics\.com|googletagmanager\.com|doubleclick\.net/, (route) => route.abort());
  const log = { events: [], google: [], errors: [] };
  ctx.on("request", (req) => {
    const url = req.url();
    if (/google-analytics\.com|googletagmanager\.com|doubleclick\.net/.test(url)) log.google.push(url);
    if (!/plausible\.io\/api\/event/.test(url)) return;
    let body = {};
    try { body = JSON.parse(req.postData() || "{}"); } catch (e) {}
    const ev = { n: body.n, u: body.u, r: body.r, p: body.p || {}, status: null, dropped: null, ipType: null, settled: false };
    log.events.push(ev);
    req.response().then((res) => {
      if (res) { ev.status = res.status(); const h = res.headers(); ev.dropped = h["x-plausible-dropped"] || null; ev.ipType = h["x-plausible-ip-type"] || null; }
      ev.settled = true;
    }).catch(() => { ev.settled = true; });
  });
  return { ctx, log };
}

// A rejected event: no response, a non-2xx status, or X-Plausible-Dropped.
const rejected = (e) => !e.settled || e.status === null || e.status < 200 || e.status >= 300 || !!e.dropped;
const describe = (e) => `${e.n}: status=${e.status} dropped=${e.dropped}${e.ipType ? " ipType=" + e.ipType : ""}`;

function checkEvents(label, events, expectedU) {
  check(`${label}: every event carries the sanitised campaign URL`, events.length > 0 && events.every((e) => e.u === expectedU), events.filter((e) => e.u !== expectedU).map((e) => `${e.n} u=${e.u}`));
  const badProps = events.filter((e) => {
    const allowed = EVENT_PROPS[e.n];
    if (!allowed) return true;
    return Object.entries(e.p).some(([k, v]) => !allowed.includes(k) || typeof v !== "string" || !/^[a-z0-9_]{1,40}$/.test(v));
  });
  check(`${label}: only known events with allowlisted properties`, badProps.length === 0, badProps.map((e) => `${e.n} ${JSON.stringify(e.p)}`));
  check(`${label}: referrer never carries a query string or fragment`, events.every((e) => e.r === null || e.r === undefined || (/^https?:\/\//.test(e.r) && !/[?#]/.test(e.r))), events.map((e) => e.r));
  if (LIVE) {
    const rej = events.filter(rejected);
    check(`${label}: Plausible accepted every event (2xx, no X-Plausible-Dropped)`, rej.length === 0, rej.map(describe));
  }
}

async function settle(log, ms = 6000) {
  const t = Date.now();
  while (Date.now() - t < ms && log.events.some((e) => !e.settled)) await wait(200);
}

async function toolFunnel(browser, engine) {
  console.log(`\n== Window Check funnel (${engine})`);
  const { ctx, log } = await newContext(browser, engine);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => log.errors.push(e.message));
  const content = `${engine}_tool_${RUN}`;
  const expectedU = `${BASE}/windows/check/?${TAG(content)}`;
  await p.goto(`${BASE}/windows/check/?${TAG(content)}${JUNK}`, { referer: "https://l.facebook.com/l.php?u=secret" });
  await p.waitForSelector(".pcard");
  await wait(1200);
  const hints = await p.$$eval('link[rel="preconnect"][href="https://plausible.io"]', (ls) => ls.map((l) => l.hasAttribute("crossorigin")));
  check(`${engine}: preconnect hints for plausible.io (with and without crossorigin)`, hints.length === 2 && hints.includes(true) && hints.includes(false), hints);
  check(`${engine}: page view sent on load, before any interaction or consent`, log.events.filter((e) => e.n === "pageview").length === 1, log.events.map((e) => e.n));

  await p.tap('[data-id="foggy_glass"]');
  await p.waitForSelector(".step-assess"); await wait(600);
  for (const a of ["where_between", "frame_sound", "affected_two_three"]) { await p.tap(`label[for="q_${a}"]`); await wait(450); }
  await p.tap('#app [data-action="goto"][data-step="2"]'); await wait(600);
  await p.locator('label[for="g1_proposed_frame_wood"]').scrollIntoViewIfNeeded();
  await p.tap('label[for="g1_proposed_frame_wood"]'); await wait(400);
  const add = p.locator('[data-action="add-group"]').first();
  await add.scrollIntoViewIfNeeded(); await add.tap(); await wait(500);
  await p.tap('.dock [data-action="goto"]'); await p.waitForSelector(".step-results"); await wait(700);
  await p.evaluate(() => document.querySelector("#explore").scrollIntoView({ block: "start" })); await wait(200);
  await p.tap("#explore > summary"); await p.waitForSelector(".chart-svg"); await wait(400);
  const heat = p.locator('label[for="sim-heating-heat_pump"]');
  await heat.scrollIntoViewIfNeeded(); await heat.tap(); await wait(600);
  const tel = p.locator('a[href="tel:+18333881840"]:visible').first();
  await tel.tap(); await wait(800);
  await wait(1500); await settle(log);

  const names = log.events.map((e) => e.n);
  const count = (n) => names.filter((x) => x === n).length;
  for (const n of ["problem_selected", "assessment_started", "assessment_completed", "project_configured", "estimate_customized", "report_viewed", "economic_simulator_used"]) {
    check(`${engine}: ${n} sent exactly once`, count(n) === 1, names);
  }
  check(`${engine}: window_group_added sent (method=add)`, log.events.some((e) => e.n === "window_group_added" && e.p.method === "add"), names);
  const pc = log.events.filter((e) => e.n === "phone_click");
  check(`${engine}: phone_click sent once with an allowed cta_location`, pc.length === 1 && CTA_LOCATIONS.includes(pc[0].p.cta_location), pc.map((e) => e.p));
  const ev = (n) => log.events.find((e) => e.n === n) || { p: {} };
  check(`${engine}: problem and outcome properties correct`, ev("problem_selected").p.problem === "foggy_glass" && ev("assessment_completed").p.problem === "foggy_glass" && /^[a-z0-9_]+$/.test(ev("assessment_completed").p.outcome || "") && ev("report_viewed").p.problem === "foggy_glass", [ev("problem_selected").p, ev("assessment_completed").p, ev("report_viewed").p]);
  check(`${engine}: project buckets correct`, ev("project_configured").p.groups === "2" && /^(1_5|6_10|11_20|21plus)$/.test(ev("project_configured").p.windows || ""), ev("project_configured").p);
  checkEvents(`${engine} tool`, log.events, expectedU);
  check(`${engine}: no Google requests on the tool`, log.google.length === 0, log.google);
  check(`${engine}: no consent banner on the tool`, !(await p.isVisible(".ac-banner")));
  check(`${engine}: no JS errors`, log.errors.length === 0, log.errors);
  await ctx.close();
}

async function sitePages(browser, engine) {
  console.log(`\n== Other pages (${engine})`);
  for (const [page, slug] of [["/", "home"], ["/windows/", "guide"], ["/privacy.html", "privacy"]]) {
    const { ctx, log } = await newContext(browser, engine);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => log.errors.push(e.message));
    const content = `${engine}_${slug}_${RUN}`;
    const expectedU = `${BASE}${page}?${TAG(content)}`;
    await p.goto(`${BASE}${page}?${TAG(content)}${JUNK}`);
    await wait(2000);
    const hints = await p.$$eval('link[rel="preconnect"][href="https://plausible.io"]', (ls) => ls.length);
    check(`${engine} ${page}: preconnect hints present`, hints === 2, hints);
    check(`${engine} ${page}: exactly one page view`, log.events.filter((e) => e.n === "pageview").length === 1, log.events.map((e) => e.n));
    if (page === "/windows/") {
      const hero = p.locator('[data-cta-location="hero"]');
      await hero.scrollIntoViewIfNeeded(); await hero.tap(); await wait(800);
      const pc = log.events.filter((e) => e.n === "phone_click");
      check(`${engine} ${page}: hero phone_click sent to Plausible without consent (cta_location=hero)`, pc.length === 1 && pc[0].p.cta_location === "hero", pc.map((e) => e.p));
      if (!LIVE) {
        // Consent path (local only; Google requests are recorded and aborted, nothing reaches GA).
        check(`${engine} ${page}: consent banner offered, GA not loaded before a choice`, (await p.isVisible(".ac-banner")) && log.google.length === 0, log.google);
        await p.tap('.ac-banner [data-choice="granted"]'); await wait(1500);
        check(`${engine} ${page}: GA loads only after Accept`, log.google.some((u) => /googletagmanager\.com\/gtag\/js/.test(u)), log.google);
        log.google.length = 0;
      }
    }
    await settle(log);
    checkEvents(`${engine} ${page}`, log.events, expectedU);
    check(`${engine} ${page}: no Google requests without consent`, log.google.length === 0, log.google);
    check(`${engine} ${page}: no JS errors`, log.errors.length === 0, log.errors);
    await ctx.close();
  }
}

/* ------------------------------------------------------------------ */
/* 3. Negative control (live only): prove rejections are detected      */
/* ------------------------------------------------------------------ */
async function negativeControl() {
  console.log("\n== Rejection detector (negative control)");
  const res = await fetch("https://plausible.io/api/event", {
    method: "POST",
    headers: { "Content-Type": "text/plain", "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/124.0.0.0 Mobile Safari/537.36" },
    body: JSON.stringify({ n: "pageview", u: `https://allocatamedia.com/windows/check/?${TAG("negative_control_" + RUN)}`, d: "allocatamedia.com", r: null, v: 37 })
  });
  const e = { n: "pageview", status: res.status, dropped: res.headers.get("x-plausible-dropped"), ipType: res.headers.get("x-plausible-ip-type"), settled: true };
  check("a bot-like event returns 202 but is flagged X-Plausible-Dropped, and the detector treats it as rejected", e.status === 202 && rejected(e), describe(e));
}

(async () => {
  console.log(`Analytics regression - ${LIVE ? "LIVE production (test UTMs: utm_source=tracking_test, utm_campaign=qa_regression, run " + RUN + ")" : "local (Plausible intercepted, nothing sent)"}`);
  unitTests();
  for (const [engine, type] of [["chromium", chromium], ["webkit", webkit]]) {
    const browser = await type.launch();
    try {
      await toolFunnel(browser, engine);
      await sitePages(browser, engine);
    } catch (e) {
      check(`${engine}: run completed`, false, e.message.split("\n")[0]);
    }
    await browser.close();
  }
  if (LIVE) await negativeControl();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
