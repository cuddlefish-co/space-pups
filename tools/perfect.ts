// Works out the fewest pups that win each level with all its stardust and its item, which is what three stars take.
//   node tools/perfect.ts 6      finds it for level 6 and prints it as JSON
//   node tools/perfect.ts --save writes lines like that from standard input into the levels and levels/perfect.json
// `npm run perfect` does both for every level.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { type LevelFile, writeLevel } from "../src/core/levelFile.ts";
import { LEVELS } from "../src/core/levels.ts";
import { Round } from "../src/core/Round.ts";
import { cycle, play } from "../src/core/sim.ts";
import { perfect } from "../src/core/solve.ts";

const WAYS = new URL("../levels/perfect.json", import.meta.url);

if (process.argv.includes("--save")) {
  const found = readFileSync(0, "utf8").trim().split("\n").map((line) => JSON.parse(line) as { name: string; pups: number | null; way: number[][] });
  const ways = JSON.parse(readFileSync(WAYS, "utf8")) as Record<string, number[][]>;
  const root = new URL("../levels/", import.meta.url);
  const paths = readdirSync(root, { recursive: true }).map(String).filter((p) => /[\\/].+\.json$/.test(p));
  const files = paths.map((p) => ({ at: new URL(p, root), file: JSON.parse(readFileSync(new URL(p, root), "utf8")) as LevelFile }));
  for (const { name, pups, way } of found) {
    const level = files.find(({ file }) => file.name === name)!;
    if (pups === null) {
      console.log(`${name}: no perfect way found`);
      process.exitCode = 1;
      continue;
    }
    // Always some to spare, so that a perfect run isn't the only way to win, but no level should need a crowd
    const helmets = Math.max(level.file.helmets, pups, Math.min(5, pups + 2));
    if (level.file.par !== pups || level.file.helmets !== helmets) console.log(`${name}: ${level.file.par} of ${level.file.helmets} is now ${pups} of ${helmets}`);
    Object.assign(level.file, { par: pups, helmets });
    writeFileSync(level.at, writeLevel(level.file));
    ways[name] = way;
  }
  const lines = LEVELS.filter(({ name }) => ways[name]).map(({ name }) => `  ${JSON.stringify(name)}: ${JSON.stringify(ways[name])}`);
  writeFileSync(WAYS, `{\n${lines.join(",\n")}\n}\n`);
} else if (!LEVELS[Number(process.argv[2]) - 1]!.puzzle) {
  // Puzzles have a way of their own: see check-puzzles.ts
  const level = LEVELS[Number(process.argv[2]) - 1]!;
  const { round } = Math;
  const roomy = { ...level, helmets: Math.max(level.helmets, 20) };
  // Levels where things move take far longer to try, so fewer rounds are followed there
  const width = cycle(new Round(roomy)) ? 4 : 30;
  // Trickier shots only where the steady ones aren't enough
  const way = perfect(roomy, width) ?? perfect(roomy, width, 1);
  // Pups that dropped back in the net don't count, which is why the number isn't the length
  let r = new Round(roomy);
  const shots = way?.map(({ shot, wait }) => [round(shot.angle * 1e5) / 1e5, round(shot.speed * 1e4) / 1e4, wait]) ?? [];
  for (const [angle, speed, wait] of shots) r = play(r, { angle: angle!, speed: speed! }, wait);
  console.log(JSON.stringify({ name: level.name, pups: way && r.status === "won" && r.gathered ? r.used : null, way: shots }));
}
