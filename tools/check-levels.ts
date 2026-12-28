// Proves every level can be won, and estimates how hard it is.
//   best:  fewest helmets the search needed (it stops looking once par is met), or the way kept in
//          levels/perfect.json if that takes fewer and still wins when it is played again
//   bot:   win rate and average pups used by a player with shaky aim
import { readFileSync } from "node:fs";
import { LEVELS } from "../src/core/levels.ts";
import { equip } from "../src/core/shop.ts";
import { Round } from "../src/core/Round.ts";
import type { LevelData } from "../src/core/types.ts";
import { options, play, score } from "../src/core/sim.ts";
import { fewest, rand, replay, some } from "../src/core/solve.ts";

const WAYS = JSON.parse(readFileSync(new URL("../levels/perfect.json", import.meta.url), "utf8")) as Record<string, number[][]>;

/** What the kept way takes, played again on the level as it is now. */
function kept(level: LevelData): number {
  const way = (WAYS[level.name] ?? []).map(([angle, speed, wait]) => ({ shot: { angle: angle!, speed: speed! }, wait: wait! }));
  const r = replay(level, way);
  return r.status === "won" ? r.used : Infinity;
}

const wobble = () => rand() + rand() - 1;

function bot(level: LevelData) {
  const games = 12;
  let wins = 0;
  let used = 0;
  for (let i = 0; i < games; i++) {
    let r = new Round(level);
    for (let turn = 0; turn < 40 && r.status === "playing" && !r.out; turn++) {
      const all = options(r);
      let best = all[Math.floor(rand() * all.length)]!;
      let bestScore = score(r) - 2;
      for (const o of some(all, 24)) {
        const s = score(play(r, o.shot, o.wait));
        if (s < bestScore) [best, bestScore] = [o, s];
      }
      const { angle, speed } = best.shot;
      r = play(r, { angle: angle + wobble() * 0.04, speed: speed * (1 + wobble() * 0.04) }, best.wait);
    }
    if (r.status === "won") {
      wins++;
      used += r.used;
    }
  }
  return `${Math.round((wins / games) * 100)}% wins, ${(used / Math.max(1, wins)).toFixed(1)} pups`;
}

// Pass level numbers to check only those, so levels can be checked in parallel.
// Add --upgraded to check them with a spare helmet.
const only = process.argv.slice(2).map(Number).filter(Boolean);
const upgraded = process.argv.includes("--upgraded");
let ok = true;
for (const [i, plain] of LEVELS.entries()) {
  const level = upgraded ? equip(plain, { lineup: true }) : plain;
  // Those are for check-puzzles.ts
  if (level.puzzle || (only.length && !only.includes(i + 1))) continue;
  const least = Math.min(fewest(level) ?? Infinity, kept(level));
  const best = least === Infinity ? null : least;
  if (best === null || best > level.par) ok = false;
  console.log(
    `${i + 1}. ${level.name}: best ${best ?? "IMPOSSIBLE"}, par ${level.par}, given ${level.helmets}; bot ${bot(level)}`,
  );
}
if (!ok) process.exitCode = 1;
