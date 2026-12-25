import type { PupKind, Vec } from "./types.ts";
import type { Stage } from "./Stage.ts";
import { LAUNCH, has } from "./rules.ts";
import { type Shot, startFlight, stepFlight } from "./flight.ts";

/** How far a shot may be turned, and how much its speed may change, to find a grip. */
const TURN = 0.14;
const PUSH = 0.12;
/** Every small change to try, the smallest first. */
const NUDGES: Array<[turn: number, push: number]> = [];
for (let a = -4; a <= 4; a++) for (let p = -3; p <= 3; p++) if (a || p) NUDGES.push([a / 4, p / 3]);
NUDGES.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** Whether a shot ends on something to hold on to, and not back in the net. For goo that is a wall and for a rope a ledge, which is what they are for. */
function holds(launcher: Vec, shot: Shot, kind: PupKind, from: Stage): boolean {
  const f = startFlight(launcher, shot, kind);
  const stage = from.clone();
  for (;;) {
    stage.tick();
    const e = stepFlight(f, stage);
    if (e?.type === "miss") return false;
    if (e?.type !== "land") continue;
    const { type } = stage.surfaces[e.surface]!;
    return has(kind, "goo") ? type === "wall" : has(kind, "line") ? type === "platform" : type !== "home";
  }
}

/** For puzzles: a shot that would miss becomes the closest one that lands, if there is one nearby. */
export function assist(stage: Stage, shot: Shot, kind: PupKind): Shot {
  const { launcher } = stage.level;
  if (holds(launcher, shot, kind, stage)) return shot;
  for (const [turn, push] of NUDGES) {
    const near = {
      angle: Math.max(LAUNCH.MIN_ANGLE, Math.min(LAUNCH.MAX_ANGLE, shot.angle + turn * TURN)),
      speed: Math.max(LAUNCH.MIN_SPEED, Math.min(LAUNCH.MAX_SPEED, shot.speed * (1 + push * PUSH))),
    };
    if (holds(launcher, near, kind, stage)) return near;
  }
  return shot;
}
