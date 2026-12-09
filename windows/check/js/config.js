/*
 * Application configuration.
 *
 * callCtaEnabled: the telephone CTA stays DISABLED in this development
 * build. Turn it on only after production approval and Lead Smart review.
 *
 * deferConsentUntilInteraction: show the analytics consent banner after the
 * visitor's first tap instead of over the first screen. Google Analytics
 * stays off until accepted either way. Set false to show it on arrival.
 *
 * dataStatus: "illustrative" while any placeholder data is in use. The
 * preview banner and "Illustrative" labels are shown whenever it is not
 * "validated".
 */
export const CONFIG = Object.freeze({
  callCtaEnabled: false,
  phoneDisplay: "(833) 388-1840",
  phoneHref: "tel:+18333881840",
  dataStatus: "illustrative",
  deferConsentUntilInteraction: true
});
