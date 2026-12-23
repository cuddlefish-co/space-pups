import type { PupView } from "./PupView.ts";

/** A way for pups to take something badly, which always looks the same and always means the same. */
export interface Reaction {
  /** For the gallery. */
  name: string;
  /** What it stands for, so that it is used for that and nothing else. */
  when: string;
  /** After a moment. With `stay` it lasts until `stop`, otherwise it passes by itself. */
  start(pup: PupView, how?: { delay?: number; stay?: boolean }): void;
  stop(pup: PupView): void;
}

/** How long swirls last when they pass by themselves, in ms. */
const SPELL = 1800;

/** Every reaction there is. Use these rather than setting eyes or arms directly, so pups react alike everywhere. The gallery shows them all. */
export const REACTIONS = {
  coverFace: {
    name: "Cover its face",
    when: "It can't bear to look: someone else missed, or there is nobody left to launch.",
    start: (pup, { delay = 0, stay = false } = {}) => pup.feel("hide", delay, stay),
    stop: (pup) => pup.calm(),
  },
  swirlEyes: {
    name: "Swirly eyes",
    when: "It is dizzy or overwhelmed: it fell itself, or there is nobody left to launch.",
    start: (pup, { delay = 0, stay = false } = {}) => pup.spin(delay, stay ? 0 : SPELL),
    stop: (pup) => pup.setDizzy(false),
  },
} satisfies Record<string, Reaction>;
export type ReactionId = keyof typeof REACTIONS;

/** Nobody is left to launch: some of a crew cover their faces and the others go swirly-eyed, until `recover`. */
export function despair(pups: PupView[]) {
  pups.forEach((pup, i) => REACTIONS[i % 3 === 1 ? "swirlEyes" : "coverFace"].start(pup, { delay: i * 110, stay: true }));
}

/** Whatever a crew was going through is over. */
export function recover(pups: PupView[]) {
  for (const pup of pups) for (const { stop } of Object.values(REACTIONS)) stop(pup);
}
