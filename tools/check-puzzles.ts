// Tries every order of pups and every place each can land, and prints which ones solve each puzzle.
//   node tools/check-puzzles.ts     all of them
//   node tools/check-puzzles.ts 2   only the second
import { inSpace, readLevel } from "../src/core/levelFile.ts";
import { typeOf } from "../src/core/pupTypes.ts";
import { Round } from "../src/core/Round.ts";
import { fly } from "../src/core/sim.ts";
import type { Shot } from "../src/core/flight.ts";
import { LAUNCH } from "../src/core/rules.ts";
import { restingPoint } from "../src/core/Round.ts";
import { PUZZLES } from "../src/puzzle/puzzles.ts";

type End = { shot: Shot; x: number; y: number; surface: number };
const known = new Map<string, End[]>();

/** Every different place the next pup can land, with everything where it is now. */
function landings(r: Round, level: string): End[] {
  const key = [level, r.queue[0]!.special, r.queue[0]!.color % 2, JSON.stringify(r.surfaces.map((s) => s.slid))].join("|");
  if (known.has(key)) return known.get(key)!;
  const places = new Map<string, End>();
  const [ANGLES, POWERS] = [90, 50];
  for (let a = 0; a <= ANGLES; a++) {
    for (let p = 0; p <= POWERS; p++) {
      const shot = {
        angle: LAUNCH.MIN_ANGLE + ((LAUNCH.MAX_ANGLE - LAUNCH.MIN_ANGLE) * a) / ANGLES,
        speed: LAUNCH.MIN_SPEED + ((LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * p) / POWERS,
      };
      const { x, y, surface } = fly(r, shot);
      if (surface === null || r.surfaces[surface]!.type === "home") continue;
      const at = restingPoint(r.surfaces[surface]!, x, y);
      const place = [surface, Math.round(at.x / 20), Math.round(at.y / 20)].join();
      if (!places.has(place)) places.set(place, { shot, x, y, surface });
    }
  }
  known.set(key, [...places.values()]);
  return known.get(key)!;
}

/** The round once the pup has landed and everything has come to rest. */
function after(r: Round, { x, y, surface }: End): Round {
  const c = r.clone();
  const kind = c.launch();
  c.land(x, y, surface, kind);
  while (c.status === "playing" && c.stage.sliding) c.tick(false);
  for (let i = 0; i < 31 && c.status === "playing"; i++) c.tick(false);
  return c;
}

const only = Number(process.argv[2]) || 0;
for (const [i, file] of PUZZLES.entries()) {
  if (only && only !== i + 1) continue;
  const level = readLevel(file, inSpace("space"));
  type Try = { r: Round; steps: string[]; way: Array<{ shot: Shot; pick: number }> };
  let open: Try[] = [{ r: new Round(level), steps: [], way: [] }];
  const solved = new Map<string, Try>();
  let tried = 0;
  while (open.length) {
    const next = new Map<string, Try>();
    for (const { r, steps, way } of open) {
      const kinds = new Set<string>();
      r.queue.forEach((kind, pick) => {
        const type = typeOf(kind, level).id;
        if (kinds.has(type)) return;
        kinds.add(type);
        const ready = r.clone();
        ready.pick(pick);
        for (const end of landings(ready, file.name)) {
          const done = after(ready, end);
          tried++;
          const t: Try = { r: done, steps: [...steps, `${type}@${end.surface}`], way: [...way, { shot: end.shot, pick }] };
          if (done.status === "won") {
            if (!solved.has(t.steps.join(" "))) solved.set(t.steps.join(" "), t);
            continue;
          }
          if (done.out) continue;
          const key = JSON.stringify([
            done.pups.map((p) => [p.surface, p.id < 0 || p.stray ? "" : typeOf(p.kind, level).id, Math.round(p.x / 12), Math.round(p.y / 12)].join()).sort(),
            done.surfaces.map((s) => s.slid),
          ]);
          if (!next.has(key)) next.set(key, t);
        }
      });
    }
    open = [...next.values()];
  }
  console.log(`${i + 1}. ${file.name}: ${solved.size} ways to solve it, out of ${tried} launches tried`);
  for (const [steps, { way }] of solved) console.log(`   ${steps}   ${JSON.stringify(way.map(({ shot, pick }) => [pick, +shot.angle.toFixed(4), +shot.speed.toFixed(3)]))}`);
}
