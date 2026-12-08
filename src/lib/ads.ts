/**
 * Ad slot configuration — the single place ad slots are switched on.
 *
 * Paste an AdSense ad-unit slot id to activate that slot; leave it an
 * empty string and the slot renders nothing at all (no empty box, no
 * layout shift). The AdSense loader script itself lives in app.html.
 */
export const AD_SLOTS = {
  /** Homepage, between Today's Answers and Solver Tools. */
  homeAfterAnswers: '',
  /** Homepage, between Solver Tools and the Why WordAuditor band. */
  homeAfterSolvers: ''
} as const;

export type AdSlotName = keyof typeof AD_SLOTS;
