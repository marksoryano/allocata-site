/*
 * Application configuration.
 *
 * callCtaEnabled: true makes every phone CTA a tel: link (approved after
 * the Lead Smart review). false shows the number on disabled buttons.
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
  callCtaEnabled: true,
  phoneDisplay: "(833) 388-1840",
  phoneHref: "tel:+18333881840",
  dataStatus: "illustrative",
  deferConsentUntilInteraction: true
});
