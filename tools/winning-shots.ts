// Prints a way to win a level: node tools/winning-shots.ts 3
// Each launch is [tick to let go at, aim in degrees, pull in pixels].
import { LEVELS } from "../src/core/levels.ts";
import { Round } from "../src/core/Round.ts";
import { LAUNCH } from "../src/core/rules.ts";
import { options, play, score } from "../src/core/sim.ts";

for (const arg of process.argv.slice(2)) {
  let r = new Round(LEVELS[Number(arg) - 1]!);
  r.advance(120);
  const shots: string[] = [];
  while (r.status === "playing" && !r.out) {
    let best: { r: Round; s: number; at: string } | null = null;
    for (const { shot, wait } of options(r)) {
      // Whole degrees and pixels, as a mouse would give.
      const deg = Math.round((shot.angle * 180) / Math.PI);
      const pull = Math.round(LAUNCH.MIN_PULL + ((LAUNCH.PULL - LAUNCH.MIN_PULL) * (shot.speed - LAUNCH.MIN_SPEED)) / (LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED));
      const speed = LAUNCH.MIN_SPEED + ((LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * (pull - LAUNCH.MIN_PULL)) / (LAUNCH.PULL - LAUNCH.MIN_PULL);
      const next = play(r, { angle: (deg * Math.PI) / 180, speed }, wait);
      const s = score(next);
      if (!best || s < best.s) best = { r: next, s, at: `[${r.stage.t + wait},${deg},${pull}]` };
    }
    r = best!.r;
    shots.push(best!.at);
  }
  console.log(`${arg}. ${r.level.name}: ${r.status} in ${r.used}: [${shots.join(",")}]`);
}
