import assert from "node:assert/strict";
import { test } from "node:test";
import { LEVELS } from "../src/core/levels.ts";
import { Round } from "../src/core/Round.ts";
import { follow } from "../src/core/solve.ts";
import { measure } from "../tools/measure.ts";

const of = (name: string) => {
  const level = LEVELS.find((l) => l.name === name)!;
  return { level, ...measure(level, { angles: 70, powers: 40 })! };
};

test("a puzzle is harder when pups have to wait for each other", () => {
  const [easy, hard] = [of("Weigh In"), of("Next Floor")];
  assert.equal(easy.order, 0);
  assert.ok(hard.order >= 2);
  assert.ok(hard.score > easy.score * 2, `${hard.score} and ${easy.score}`);
});

test("the way it finds solves the puzzle", () => {
  const { level, way, steps } = of("Leg Up");
  assert.equal(way.length, steps);
  assert.equal(follow(new Round(level), way).status, "won");
});
