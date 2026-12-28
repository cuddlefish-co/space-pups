import Phaser from "phaser";
import { type Shoulder, armPath, clearsWalls, partOf, sideOf } from "../core/arms.ts";
import { dist } from "../core/Round.ts";
import type { Stage } from "../core/Stage.ts";
import type { Vec } from "../core/types.ts";
import { drop } from "./goo.ts";
import { curved, drawLimb } from "./tentacle.ts";
import type { PupView } from "./PupView.ts";
import { COLORS } from "./theme.ts";

/** How long two pups take to reach each other, in ms. */
export const LINK_GROW = 320;

/** Which others each pup has its tentacles on. It can't stand on those or cheer with them, and it turns to where they all go. */
export class Grips {
  private on = new Map<number, Vec[]>();

  take(id: number, other: Vec, count = 1) {
    this.on.set(id, [...(this.on.get(id) ?? []), ...Array.from({ length: count }, () => other)]);
  }

  show(id: number, pup: PupView) {
    const others = this.on.get(id) ?? [];
    const side = sideOf(pup, others, pup.side);
    const left = others.length === 1 ? Number(others[0]!.x < pup.x) : side ? (side < 0 ? others.length : 0) : Math.floor(others.length / 2);
    pup.hold(others.length, left, side);
  }
}

interface End extends Shoulder {
  color: number;
  /** The colour of its body, if that isn't green. */
  skin?: number;
  /** How far to one side a tentacle starts for somebody there. */
  girth?: number;
  thick: number;
}

/** Where the outer tentacle on the side of another pup starts. */
const outer = (a: End, b: End): End => ({ ...a, under: { x: a.under.x + Phaser.Math.Clamp((b.at.x - a.at.x) / 20, -1, 1) * (a.girth ?? 0), y: a.under.y } });

/**
 * Two pups holding tentacles. `meet` is how much of the way the first one reaches,
 * `age` how many ms ago they began, and `beat` keeps links from swaying and dripping together. With walls on
 * the `stage` in the way they reach through the opening.
 */
export function drawLink(g: Phaser.GameObjects.Graphics, one: End, other: End, { meet, age, time, beat, stage }: { meet: number; age: number; time: number; beat: number; stage?: Stage }) {
  const [a, b] = [outer(one, other), outer(other, one)];
  const grown = Phaser.Math.Clamp(age / LINK_GROW, 0, 1);
  const [p, q] = [a.under, b.under];
  const far = Math.max(1, dist(p, q));
  const along = { x: (q.x - p.x) / far, y: (q.y - p.y) / far };
  const steep = Math.abs(along.y);
  // It hangs a little when it goes across, and bows out to one side when it goes up.
  const out = (Math.abs(along.x) > 0.1 ? Math.sign(along.x) * Math.sign(along.y || 1) : 1) * 9 * steep;
  const sway = Math.sin(time / 300 + beat) * 1.2;
  let grip = { x: p.x + (q.x - p.x) * meet + out + sway, y: p.y + (q.y - p.y) * meet + 5 * (1 - steep) };
  // Each side reaches out a tentacle from under its chin and they grip in the middle, in one smooth line.
  const reaching = (from: Vec, way: number, share: number, grown: number) => {
    const tip = { x: from.x + (grip.x - from.x) * grown, y: from.y + (grip.y - from.y) * grown };
    const reach = far * share * grown * 0.4;
    // Reaching up, it has to go round its own head and helmet first.
    const up = Math.max(0, -along.y * way) * grown;
    return curved(from, [
      { x: from.x + (tip.x - from.x) * 0.3 + Math.sign(out) * 15 * up, y: from.y + (tip.y - from.y) * 0.1 + 4 },
      { x: tip.x - along.x * way * reach + Math.sign(out) * 6 * up, y: tip.y - along.y * way * reach },
    ], tip);
  };
  const [ours, theirs] = [reaching(p, 1, meet, 1), reaching(q, -1, 1 - meet, 1)];
  const hanging = [...ours, ...theirs.reverse()];
  const free = !stage || clearsWalls(stage, hanging) && [reaching(p, 1, meet, grown), reaching(q, -1, 1 - meet, grown)].every((path) => clearsWalls(stage, path));
  const path = free ? null : armPath(stage, a, b, [a.at, ...hanging, b.at]);
  if (!free && !path) return;
  if (path) grip = partOf(path, meet).at(-1)!;
  for (const [pup, way, share] of [[a, 1, meet], [b, -1, 1 - meet]] as const) {
    if (!share) continue;
    const line = path ? partOf(way > 0 ? path : [...path].reverse(), share * grown) : reaching(pup.under, way, share, grown);
    drawLimb(g, line, pup.color, pup.thick, 2.2, false, pup.skin ?? COLORS.GLORP);
  }
  // Slime drips from where they grip.
  const fall = ((time + beat) % 2600) / 900;
  if (grown === 1 && fall < 1) drop(g, grip.x, grip.y + fall * fall * 40, 1.8, COLORS.SLIME, 1 - fall);
  const flash = Phaser.Math.Clamp(1 - (age - LINK_GROW) / 350, 0, 1);
  if (grown === 1 && flash > 0) {
    g.fillStyle(0xffffff, flash * 0.8).fillCircle(grip.x, grip.y, 5 + (1 - flash) * 12);
  }
}

/** One pup lifting or holding another with two tentacles, one round each side of it. */
export function drawHold(g: Phaser.GameObjects.Graphics, lifter: End, held: End, time: number, stage: Stage) {
  const [p, q] = [lifter.under, held.under];
  const up = q.y < p.y;
  const pull = Math.sin(time / 240) * 0.8;
  for (const side of [-1, 1]) {
    const from = { x: p.x + side * 3, y: p.y };
    const to = { x: q.x + side * 5, y: q.y + (up ? 3 : 1) };
    // Past its own head on the way up, or round the head of the one below on the way down
    const bend = [
      { x: from.x + side * (up ? 15 : 4) + pull, y: from.y + (to.y - from.y) * 0.3 },
      { x: to.x + side * (up ? 4 : 13) + pull, y: to.y - (to.y - from.y) * 0.25 },
    ] as const;
    const path = armPath(stage, lifter, held, curved(from, bend, to), side * (up ? 3 : -3));
    if (path) drawLimb(g, path, lifter.color, lifter.thick, 2.4, false, lifter.skin ?? COLORS.GLORP);
  }
}
