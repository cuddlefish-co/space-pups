import type Phaser from "phaser";
import { drawFace } from "./diver.ts";
import { type Eyes, SLIM, coverEyes, drawHead, drawSwirl } from "./PupView.ts";
import { COLORS } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;

/** What sort of feeling a face shows. */
export const FAMILIES = {
  calm: "Calm",
  uneasy: "Uneasy",
  alarmed: "Alarmed",
  upset: "Upset",
  gone: "Can't look",
} as const;
export type Family = keyof typeof FAMILIES;

export interface PupFace {
  name: string;
  family: Family;
  /** What it stands for, so that it is used for that. */
  means: string;
  /** Where it is in the game. */
  seen: string;
  /** The code that draws it. */
  use: string;
  /** Around 0,0. */
  draw(g: G, seconds: number): void;
}

const plain = (eyes: Eyes) => ({ use: `drawHead(g, null, false, "${eyes}")`, draw: (g: G) => drawHead(g, null, false, eyes) });
const crew = (face: Parameters<typeof drawFace>[1]) => ({ use: `drawFace(g, "${face}", facing, seconds)`, draw: (g: G, seconds: number) => drawFace(g, face, 0, seconds) });

/** Every face a space pup makes. Pick one of these for a new scene before drawing another. */
export const FACES: readonly PupFace[] = [
  { name: "Sleepy stare", family: "calm", means: "Nothing much is going on. The face they all have.", seen: "Everywhere", ...plain("open") },
  { name: "Asleep", family: "calm", means: "Waiting to be found.", seen: "Goal pups in Acts 2 to 4", ...plain("asleep") },
  { name: "Sweat drop", family: "uneasy", means: "Something isn't right.", seen: "Ocean opening", ...crew("drip") },
  { name: "Gritted teeth", family: "uneasy", means: "Hard work, or holding on.", seen: "Ocean opening", ...crew("teeth") },
  { name: "Eyes shut tight", family: "uneasy", means: "Here it comes.", seen: "Ocean opening, before the landing", ...crew("brace") },
  { name: "Gasp", family: "alarmed", means: "Did you see that?", seen: "Ocean opening", ...crew("gasp") },
  { name: "Shocked", family: "alarmed", means: "It happened out of nowhere.", seen: "Nyan opening, Vulpine and F.O.R.G.E. pilots", ...plain("wide") },
  { name: "Grimace", family: "alarmed", means: "That was our fault.", seen: "Nyan and Baja openings", ...plain("grimace") },
  { name: "Sad", family: "upset", means: "Something is broken or lost.", seen: "Baja opening", ...plain("sad") },
  { name: "Angry", family: "upset", means: "Taking it out on the roadster.", seen: "Nyan act page", ...plain("angry") },
  {
    name: "Covered face", family: "gone", means: "It can't bear to look.", seen: "Misses, no pups left, Nyan and Baja openings", use: 'REACTIONS.coverFace.start(pup)',
    draw: (g) => {
      drawHead(g, null);
      coverEyes(g, 1, COLORS.GLORP);
    },
  },
  {
    name: "Swirly eyes", family: "gone", means: "Dizzy or overwhelmed.", seen: "Pups that fell, no pups left", use: "REACTIONS.swirlEyes.start(pup)",
    draw: (g, seconds) => {
      drawHead(g, null, false, "none");
      for (const s of [-1, 1]) {
        g.save().translateCanvas(s * 8.4 * SLIM, -0.5).scaleCanvas(0.95, 0.95).rotateCanvas((seconds / 1.5) * Math.PI * 2);
        drawSwirl(g);
        g.restore();
      }
    },
  },
  { name: "Turned away", family: "gone", means: "Looking at the same thing we are.", seen: "Baja and ocean openings", ...plain("back") },
];
