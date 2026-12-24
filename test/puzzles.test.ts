import assert from "node:assert/strict";
import { test } from "node:test";
import { assist } from "../src/core/assist.ts";
import { speedOf } from "../src/core/flight.ts";
import { inSpace, readLevel } from "../src/core/levelFile.ts";
import { LEVELS } from "../src/core/levels.ts";
import { typeOf } from "../src/core/pupTypes.ts";
import { Round } from "../src/core/Round.ts";
import { play } from "../src/core/sim.ts";
import { PUZZLES } from "../src/puzzle/puzzles.ts";

/** The way to solve each: which pup, the angle it goes, and how far to pull. `node tools/check-puzzles.ts` looks for any others. */
const WAYS: Array<Array<[type: string, angle: number, pull: number]>> = [
  [["regular", -1.508, 113.3], ["heavy", -2.136, 113.3], ["regular", -1.068, 160.0]],
  [["red", -1.948, 160.0], ["red", -1.885, 86.7], ["blue", -2.388, 173.3], ["blue", -1.194, 133.3]],
  [["heavy", -2.325, 113.3], ["sticky", -1.571, 126.7], ["heavy", -1.948, 126.7], ["regular", -1.194, 140.0]],
];
const levels = PUZZLES.map((file) => readLevel(file, inSpace("space")));

/** Launches these as a player would, with the help puzzles give. */
function launch(round: Round, way: (typeof WAYS)[number]): Round {
  return way.reduce((r, [type, angle, pull]) => {
    const ready = r.clone();
    ready.pick(ready.queue.findIndex((kind) => typeOf(kind, r.level).id === type));
    return play(ready, assist(ready.stage, { angle, speed: speedOf(pull) }, ready.queue[0]!));
  }, round);
}

test("each puzzle can be solved with its own pups and nothing else", () => {
  levels.forEach((level, i) => {
    const r = launch(new Round(level), WAYS[i]!);
    assert.deepEqual([level.name, r.status, r.used], [level.name, "won", level.helmets]);
  });
});

test("the same launches in any other order don't solve a puzzle", () => {
  const orders = <T>(list: T[]): T[][] => (list.length < 2 ? [list] : list.flatMap((x, i) => orders(list.toSpliced(i, 1)).map((rest) => [x, ...rest])));
  levels.forEach((level, i) => {
    for (const way of orders(WAYS[i]!).slice(1)) assert.equal(launch(new Round(level), way).status, "playing", `${level.name}: ${way.map(([type]) => type)}`);
  });
});

test("a launch in a puzzle can be taken back, pieces and all", () => {
  const before = new Round(levels[0]!);
  const places = () => before.surfaces.map(({ x, y }) => [x, y]);
  const was = places();
  const after = launch(before, WAYS[0]!.slice(1, 2));
  assert.ok(after.stage.pressed.size && after.surfaces.some((s, i) => s.x !== was[i]![0]));
  assert.deepEqual(places(), was);
  assert.equal(before.stage.pressed.size, 0);
});

test("the levels of the acts have nothing from the puzzles in them", () => {
  for (const level of LEVELS) assert.ok(!level.puzzle && level.surfaces.every((s) => !s.pad && !s.slides), level.name);
});
