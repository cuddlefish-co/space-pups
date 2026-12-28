// Tries every order of pups, every place each can land and every way they can get about after that, and prints which ones solve each puzzle.
//   node tools/check-puzzles.ts                   all of them
//   node tools/check-puzzles.ts "Leg Up"          only that one
//   node tools/check-puzzles.ts "Leg Up" boost    if pups couldn't do that: hop, drop, climb, boost, cross or goo
import { allMoves } from "../src/core/moves.ts";
import { typeOf } from "../src/core/pupTypes.ts";
import { Round } from "../src/core/Round.ts";
import { type Shot, startFlight, stepFlight } from "../src/core/flight.ts";
import { LAUNCH, has } from "../src/core/rules.ts";
import { restingPoint } from "../src/core/Round.ts";
import { LEVELS } from "../src/core/levels.ts";

type End = { shot: Shot; x: number; y: number; surface: number };
const known = new Map<string, End[]>();
const round = (n: number, to: number) => Math.round(n / to);

/** Every different place the next pup can land, with everything where it is now. */
function landings(r: Round): End[] {
  const { level } = r;
  const goo = has(r.queue[0]!, "goo");
  const key = [level.name, r.queue[0]!.special, r.queue[0]!.color % 2, JSON.stringify(r.surfaces.map((s) => [s.slid, s.full, s.railed && round(s.railed, 0.03), s.stuck && [round(s.x, 6), round(s.y, 6)]]))].join("|");
  if (known.has(key)) return known.get(key)!;
  const places = new Map<string, End>();
  const [ANGLES, POWERS] = [70, 40];
  for (let a = 0; a <= ANGLES; a++) {
    for (let p = 0; p <= POWERS; p++) {
      const shot = {
        angle: LAUNCH.MIN_ANGLE + ((LAUNCH.MAX_ANGLE - LAUNCH.MIN_ANGLE) * a) / ANGLES,
        speed: LAUNCH.MIN_SPEED + ((LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * p) / POWERS,
      };
      // Nothing moves between launches, so the stage doesn't have to
      const f = startFlight(level.launcher, shot, r.queue[0]);
      let e = stepFlight(f, r.stage);
      while (e?.type !== "land" && e?.type !== "miss") e = stepFlight(f, r.stage);
      if (e.type === "miss" || r.surfaces[e.surface]!.type === "home") continue;
      const { x, y } = f;
      const { surface } = e;
      const at = goo ? { x, y } : restingPoint(r.surfaces[surface]!, x, y);
      const place = [surface, round(at.x, goo ? 60 : 20), round(at.y, 20)].join();
      if (!places.has(place)) places.set(place, { shot, x, y, surface });
    }
  }
  known.set(key, [...places.values()]);
  return known.get(key)!;
}

/** Wait until everything has come to rest. */
function rest(c: Round): Round {
  // Pups can start to walk once things have come to rest, and set magnets going again
  for (let still = 0, t = 0; still < 31 && t < 600 && c.status === "playing"; t++) {
    c.tick(false);
    still = c.stage.sliding ? 0 : still + 1;
  }
  return c;
}

/** The round once the pup has landed. */
function after(r: Round, { x, y, surface }: End): Round {
  const c = r.clone();
  const kind = c.launch();
  if (has(kind, "goo")) c.splat(x, y, surface);
  else c.land(x, y, surface, kind);
  return rest(c);
}

const only = process.argv[2];
const puzzles = LEVELS.filter(({ name, puzzle }) => puzzle && (!only || name === only));
const without = process.argv[3];
/** More than this many steps in a row without a launch lead nowhere new. */
const STEPS = 3;
for (const level of puzzles) {
  type Try = { r: Round; steps: string[]; way: unknown[]; moved: number };
  const seen = new Map<string, number>();
  let open: Try[] = [{ r: new Round(level), steps: [], way: [], moved: 0 }];
  const solved = new Map<string, Try>();
  let tried = 0;
  while (open.length) {
    const next: Try[] = [];
    const add = (t: Try) => {
      tried++;
      if (t.r.status === "won") {
        if (!solved.has(t.steps.join(" "))) solved.set(t.steps.join(" "), t);
        return;
      }
      const { r } = t;
      const key = JSON.stringify([
        r.queue.map((kind) => typeOf(kind, level).id).sort(),
        r.pups.map((p) => [p.surface, p.id < 0 || p.stray ? "" : typeOf(p.kind, level).id, round(p.x, 12), round(p.y, 12)].join()).sort(),
        r.surfaces.map((s) => [s.slid, s.railed && round(s.railed, 0.1), s.stuck && [round(s.x, 12), round(s.y, 12)]]),
      ]);
      if ((seen.get(key) ?? 99) <= t.moved) return;
      seen.set(key, t.moved);
      next.push(t);
    };
    for (const { r, steps, way, moved } of open) {
      const kinds = new Set<string>();
      r.queue.forEach((kind, pick) => {
        const type = typeOf(kind, level).id;
        if (kinds.has(type) || type === without) return;
        kinds.add(type);
        const ready = r.clone();
        ready.pick(pick);
        for (const end of landings(ready)) add({ r: after(ready, end), steps: [...steps, `${type}@${end.surface}`], way: [...way, [type, +end.shot.angle.toFixed(4), +end.shot.speed.toFixed(3)]], moved: 0 });
      });
      if (moved >= STEPS) continue;
      // Where a pup with a collar stands makes a difference to what is on a rail
      if (level.surfaces.some((s) => s.rail)) {
        for (const { id, surface, stray, dangles } of r.pups) {
          const { x, width = 0, type } = r.surfaces[surface]!;
          if (stray || dangles !== undefined || type !== "platform") continue;
          for (const to of [-0.5, 0, 0.5]) {
            const c = r.clone();
            c.drag(id, { x: x + to * width, y: 0 });
            c.drop();
            add({ r: rest(c), steps: [...steps, `${typeOf(r.pup(id).kind, level).id}-walk@${surface}`], way: [...way, [id, "walk", Math.round(x + to * width)]], moved: moved + 1 });
          }
        }
      }
      for (const { id, move } of allMoves(r)) {
        if (move.kind === without) continue;
        const c = r.clone();
        c.go(id, move);
        add({ r: rest(c), steps: [...steps, `${typeOf(r.pup(id).kind, level).id}-${move.kind}@${move.surface}`], way: [...way, [id, move.surface, Math.round(move.at.x)]], moved: moved + 1 });
      }
    }
    open = next;
  }
  const best = [...solved.values()].sort((a, b) => a.way.length - b.way.length);
  console.log(`${level.name}${without ? ` without ${without}` : ""}: ${solved.size} ways to solve it, out of ${tried} steps tried`);
  for (const { steps, way } of best.slice(0, 12)) console.log(`   ${steps.join(" ")}   ${JSON.stringify(way)}`);
}
