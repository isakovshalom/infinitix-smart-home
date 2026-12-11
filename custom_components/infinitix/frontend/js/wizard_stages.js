// The wizard's seven work stages (0.29.0).  Each stage covers one or more internal wizard steps, in order.
// Internal steps: 0 property, 1 home, 2 rooms, 3 pairing, 4 identify, 5 media, 6 cameras, 7 alarm, 8 assign, 9 scenarios, 10 customize, 11 preview.

export const TOTAL_STEPS = 12;
export const DRAFT_VERSION = 2; // drafts saved by 0.28 and older used 10 steps: they restart at step 0 with their data kept
export const STAGES = [[0, 1, 2], [3], [4], [5, 6, 7], [8], [9], [10, 11]];

/** The stage (0-based) an internal step belongs to. */
export const stageOfStep = (step) => Math.max(0, STAGES.findIndex((s) => s.includes(step)));

/** How many stages are finished: all of them once the wizard was completed; otherwise the stages before the current one. */
export function stagesDone(wizard) {
  if (!wizard) return 0;
  if (wizard.completed) return STAGES.length;
  return wizard.draft?.v === DRAFT_VERSION ? stageOfStep(wizard.step || 0) : 0;
}
