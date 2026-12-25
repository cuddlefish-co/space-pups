import assert from "node:assert/strict";
import { test } from "node:test";
import { moveTo } from "../src/core/moves.ts";
import { Round } from "../src/core/Round.ts";
import { readLevel } from "../src/core/levelFile.ts";
import { LEVELS } from "../src/core/levels.ts";
import { dusty, sole } from "../tools/dusty.ts";
import { explore } from "../tools/explore.ts";

test("there is one way to pick up all the stardust in a puzzle and solve it", () => {
  for (const name of ["Weigh In", "Over the Edge", "Pull Me Up", "Stay or Go", "Come Out"]) {
    const level = LEVELS.find((l) => l.name === name)!;
    const all = 2 ** level.dust!.length - 1;
    const g = dusty(explore(level, { angles: 60, powers: 34 })!);
    const path = g.shortest(all);
    assert.ok(path, name);
    assert.equal(sole(g, all, path), 0, name);
  }
});

test("a pup in a puzzle picks up stardust on foot, in a hop and on a lift", () => {
  const r = new Round(readLevel({
    name: "walk", puzzle: true, helmets: 2, par: 2, specials: ["heavy", null], goals: [{ x: 60, y: 100 }],
    dust: [{ x: 230, y: 570 }, { x: 290, y: 570 }, { x: 400, y: 500 }],
    surfaces: [
      { type: "platform", x: 200, y: 600, width: 100, height: 10 },
      { type: "platform", x: 290, y: 600, width: 40, height: 10 },
      { type: "platform", x: 400, y: 600, width: 50, height: 10, slides: [{ pad: 1, x: 0, y: -160 }] },
      { type: "platform", x: 500, y: 600, width: 50, height: 10, pad: { id: 1, by: "heavy" } },
    ],
  }));
  r.land(165, 580, 1, { color: 0 });
  assert.deepEqual([...r.dust], []);
  const { id } = r.pups.at(-1)!;
  r.drag(id, { x: 235, y: 570 });
  r.drop();
  assert.deepEqual([...r.dust], [0]);
  r.go(id, moveTo(r, id, 2, 290)!);
  assert.deepEqual([...r.dust], [0, 1]);
  r.land(400, 580, 3, { color: 0 });
  r.land(500, 580, 4, { color: 0, special: "heavy" });
  for (let i = 0; i < 300; i++) r.tick(false);
  assert.deepEqual([...r.dust], [0, 1, 2]);
});
