// How hard each puzzle is. See "How hard is it?" in README.md.
//   node tools/difficulty.ts            all of them, in the order they are played
//   node tools/difficulty.ts space      those of one world
//   node tools/difficulty.ts "Leg Up"   one, with a way to solve it and what has to wait for what
//   node tools/difficulty.ts --json 9   level 9, or "Leg Up", the way levels/difficulty.json has it
//   node tools/difficulty.ts --save     puts lines like that from standard input into levels/difficulty.json
// `npm run difficulty` does both for every puzzle.
import { readFileSync, writeFileSync } from "node:fs";
import { type Scores, fingerprint } from "../src/core/difficulty.ts";
import { LEVELS, WORLDS } from "../src/core/levels.ts";
import { measure } from "./measure.ts";

const SCORES = new URL("../levels/difficulty.json", import.meta.url);
const files = WORLDS.flatMap((w) => w.files);
const [only, which] = process.argv.slice(2);

if (only === "--save") save();
else if (only === "--json") json();
else print();

function save() {
  const all = JSON.parse(readFileSync(SCORES, "utf8")) as Scores;
  for (const line of readFileSync(0, "utf8").split("\n").filter(Boolean)) Object.assign(all, JSON.parse(line));
  // In the order they are played, without the ones that are gone
  const lines = files.flatMap(({ name }) => (all[name] ? [`  ${JSON.stringify(name)}: ${JSON.stringify(all[name])}`] : []));
  writeFileSync(SCORES, `{\n${lines.join(",\n")}\n}\n`);
}

function json() {
  const i = Number(which) ? Number(which) - 1 : files.findIndex(({ name }) => name === which);
  if (!LEVELS[i]?.puzzle) return;
  const d = measure(LEVELS[i]);
  if (d) console.log(JSON.stringify({ [files[i]!.name]: { score: d.score, of: fingerprint(files[i]!) } }));
  else {
    console.error(`${files[i]!.name}: can't be solved`);
    process.exitCode = 1;
  }
}

function print() {
  const world = WORLDS.find(({ id }) => id === only);
  const names = only ? world?.levels.map((_, i) => world.files[i]!.name) ?? [only] : LEVELS.map(({ name }) => name);
  for (const level of LEVELS.filter(({ name, puzzle }) => puzzle && names.includes(name))) {
    const d = measure(level);
    if (!d) {
      console.log(`${level.name}: can't be solved`);
      process.exitCode = 1;
      continue;
    }
    console.log(`${level.name.padEnd(22)} ${String(d.score).padStart(3)}   order ${d.order}, parts ${d.parts}, steps ${d.steps}, luck ${d.luck.toFixed(1)}, aim ${d.aim.toFixed(1)}   (${d.states} states, ${Math.round(d.open * 100)}% still open)`);
    if (only && !world) d.path.forEach((s, i) => console.log(`   ${i + 1}. ${s.label}${d.before.some(([, b]) => b === i) ? ` (after ${d.before.filter(([, b]) => b === i).map(([a]) => a + 1).join(", ")})` : ""}   ${JSON.stringify(s.way)}`));
  }
}
