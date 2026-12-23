import Phaser from "phaser";
import type { Vec } from "../core/types.ts";
import { dist } from "../core/Round.ts";
import { drop } from "./goo.ts";
import { drawTentacle } from "./tentacle.ts";
import { COLORS } from "./theme.ts";

/** How long two pups take to reach each other, in ms. */
export const LINK_GROW = 320;

interface End {
  /** Where its tentacle starts. */
  under: Vec;
  color: number;
  /** The colour of its body, if that isn't green. */
  skin?: number;
  thick: number;
}

/**
 * Two pups holding tentacles. `meet` is how much of the way the first one reaches,
 * `age` how many ms ago they began, and `beat` keeps links from swaying and dripping together.
 */
export function drawLink(g: Phaser.GameObjects.Graphics, a: End, b: End, { meet, age, time, beat }: { meet: number; age: number; time: number; beat: number }) {
  const grown = Phaser.Math.Clamp(age / LINK_GROW, 0, 1);
  const [p, q] = [a.under, b.under];
  const far = Math.max(1, dist(p, q));
  const along = { x: (q.x - p.x) / far, y: (q.y - p.y) / far };
  const steep = Math.abs(along.y);
  // It hangs a little when it goes across, and bows out to one side when it goes up.
  const out = (Math.abs(along.x) > 0.1 ? Math.sign(along.x) * Math.sign(along.y || 1) : 1) * 9 * steep;
  const sway = Math.sin(time / 300 + beat) * 1.2;
  const grip = { x: p.x + (q.x - p.x) * meet + out + sway, y: p.y + (q.y - p.y) * meet + 5 * (1 - steep) };
  // Each side reaches out a tentacle from under its chin and they grip in the middle, in one smooth line.
  for (const [pup, way, share] of [[a, 1, meet], [b, -1, 1 - meet]] as const) {
    if (!share) continue;
    const from = pup.under;
    const tip = { x: from.x + (grip.x - from.x) * grown, y: from.y + (grip.y - from.y) * grown };
    const reach = far * share * grown * 0.4;
    // Reaching up, it has to go round its own head and helmet first.
    const up = Math.max(0, -along.y * way) * grown;
    const bend = [
      { x: from.x + (tip.x - from.x) * 0.3 + Math.sign(out) * 15 * up, y: from.y + (tip.y - from.y) * 0.1 + 4 },
      { x: tip.x - along.x * way * reach + Math.sign(out) * 6 * up, y: tip.y - along.y * way * reach },
    ] as const;
    drawTentacle(g, from, bend, tip, pup.color, pup.thick, 2.2, false, pup.skin ?? COLORS.GLORP);
  }
  // Slime drips from where they grip.
  const fall = ((time + beat) % 2600) / 900;
  if (grown === 1 && fall < 1) drop(g, grip.x, grip.y + fall * fall * 40, 1.8, COLORS.SLIME, 1 - fall);
  const flash = Phaser.Math.Clamp(1 - (age - LINK_GROW) / 350, 0, 1);
  if (grown === 1 && flash > 0) {
    g.fillStyle(0xffffff, flash * 0.8).fillCircle(grip.x, grip.y, 5 + (1 - flash) * 12);
  }
}
