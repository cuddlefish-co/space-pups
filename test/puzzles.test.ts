import { difficultyOf, fingerprint } from "../src/core/difficulty.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { armPath, clearsWalls, sideOf } from "../src/core/arms.ts";
import { assist } from "../src/core/assist.ts";
import { explain } from "../src/core/explain.ts";
import { speedOf } from "../src/core/flight.ts";
import { inSpace, readLevel } from "../src/core/levelFile.ts";
import { LEVELS, WORLDS } from "../src/core/levels.ts";
import { typeOf } from "../src/core/pupTypes.ts";
import { type MoveKind, back, fall, moveTo, over, overEdge, teeters, whyStays } from "../src/core/moves.ts";
import { ORIGIN, Round } from "../src/core/Round.ts";
import { type Go, type Launch, follow, replay } from "../src/core/solve.ts";
import { dist } from "../src/core/Round.ts";
import type { PupKind, SurfaceDef } from "../src/core/types.ts";

/** The way to solve each: which pup, the angle it goes, and how far to pull, and who is dragged where after that. `node tools/check-puzzles.ts` looks for any others. */
const WAYS: Record<string, Array<Launch | Go>> = JSON.parse(readFileSync(new URL("../levels/perfect.json", import.meta.url), "utf8"));
const levels = LEVELS.filter(({ puzzle }) => puzzle);

test("a score has a question mark once its puzzle has changed, and only puzzles have one", () => {
  const files = WORLDS.flatMap((w) => w.files);
  const file = files.find(({ name }) => name === "Leg Up")!;
  assert.match(difficultyOf(file), /^Difficulty \d+\??$/);
  assert.match(difficultyOf({ ...file, helmets: file.helmets + 7 }), /^Difficulty \d+\?$/);
  assert.equal(difficultyOf({ ...file, name: "Nobody Knows" }), "Not scored");
  assert.equal(difficultyOf(files.find(({ puzzle }) => !puzzle)!), "Not scored");
  assert.equal(fingerprint({ ...file, hint: "Something else", par: 9 }), fingerprint(file));
  assert.equal(fingerprint(Object.fromEntries(Object.entries(file).reverse()) as unknown as typeof file), fingerprint(file));
});

test("each puzzle can be solved with its first pups and nothing else, and has at most one to spare", () => {
  levels.forEach((level) => {
    const r = follow(new Round(level), WAYS[level.name]!);
    assert.deepEqual([level.name, r.status, r.used], [level.name, "won", level.par]);
    // Winning ends a level, so what is left by then could never be picked up
    assert.equal(follow(new Round(level), WAYS[level.name]!.slice(0, -1)).status, "playing", level.name);
    assert.ok(level.helmets - level.par <= 1, level.name);
  });
});

test("the same launches in any other order don't solve a puzzle", () => {
  const orders = <T>(list: T[]): T[][] => (list.length < 2 ? [list] : list.flatMap((x, i) => orders(list.toSpliced(i, 1)).map((rest) => [x, ...rest])));
  for (const name of ["Tip the Scales", "Hold Still", "Goo Shot", "Both Hands Full"]) {
    const level = levels.find((l) => l.name === name)!;
    const types = (way: Launch[]) => way.map(([type]) => type).join();
    // Two of the same type can change places, since either of them can walk to where it has to be
    for (const way of (orders(WAYS[name]!) as Launch[][]).filter((way) => types(way) !== types(WAYS[name] as Launch[]))) assert.equal(follow(new Round(level), way).status, "playing", `${name}: ${way.map(([type]) => type)}`);
  }
});

test("pups in the right places but a little off walk the rest of the way and win, even where the player put them", () => {
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const level of levels) {
    const won = follow(new Round(level), WAYS[level.name]!);
    for (let n = 0; n < 6; n++) {
      const r = won.clone();
      r.status = "playing";
      for (const p of r.pups) {
        const alone = r.pups.every((q) => q === p || q.surface !== p.surface);
        if (p.id < 0 || !alone || p.dangles !== undefined || !r.canDrag(p.id) || r.surfaces[p.surface]!.type !== "platform") continue;
        const [from, to] = r.room(p);
        Object.assign(p, { x: from + random() * (to - from), placed: n % 2 === 0 });
      }
      r.drop();
      assert.equal(r.status, "won", `${level.name}: ${r.pups.map(({ id, x }) => `${id} at ${Math.round(x)}`)}`);
    }
  }
});

test("a pup stays where the player put it as long as walking on wouldn't win", () => {
  const r = new Round(levels.find(({ name }) => name === "Push and Pull")!);
  const room = (x: number) => r.surfaces.findIndex((s) => s.type === "platform" && s.x === x && s.y === 720);
  const id = r.land(300, 700, room(300), { color: 0 });
  r.drag(id, { x: 288, y: 0 });
  r.drop();
  r.advance(100);
  assert.deepEqual([r.pup(id).x, r.pup(id).placed, r.status], [288, true, "playing"]);
  r.land(374, 700, room(362), { color: 1 });
  assert.equal(r.status, "won");
  assert.ok(r.pup(id).x > 288);
});

test("puzzles where pups get about can't be solved without that", () => {
  // Here only the stardust takes it
  const detours = ["Loose Ends", "Two for One", "Two's Company"];
  levels.forEach((level) => {
    const way = WAYS[level.name]!;
    const launches = way.filter((step) => Array.isArray(step));
    if (launches.length === way.length) return;
    const r = follow(new Round(level), launches);
    assert.ok(detours.includes(level.name) ? !r.gathered : r.status === "playing", level.name);
  });
});

test("a launch in a puzzle can be taken back, pieces and all", () => {
  const before = new Round(levels.find(({ name }) => name === "Tip the Scales")!);
  const places = () => before.surfaces.map(({ x, y }) => [x, y]);
  const was = places();
  const after = follow(before, WAYS["Tip the Scales"]!.slice(1, 2));
  assert.ok(after.stage.pressed.size && after.surfaces.some((s, i) => s.x !== was[i]![0]));
  assert.deepEqual(places(), was);
  assert.equal(before.stage.pressed.size, 0);
});

/** Two shelves and whoever lands on the first, with nothing else near. */
function shelves(below: number, across: number, kinds: PupKind[], more: SurfaceDef[] = []): Round {
  const r = new Round(readLevel({
    name: "shelves", puzzle: true, helmets: 1, par: 1, goals: [{ x: 60, y: 100 }],
    surfaces: [{ type: "platform", x: 200, y: 600, width: 110, height: 10 }, { type: "platform", x: 200 + across, y: 600 + below, width: 110, height: 10 }, ...more],
  }));
  kinds.forEach((kind, i) => r.land(230 - i * 34, 580, 1, kind));
  return r;
}
const plain: PupKind = { color: 0 };
const heavy: PupKind = { color: 0, special: "heavy" };
const baby: PupKind = { color: 0, special: "baby" };
const how = (r: Round, x: number, id = 1) => {
  const move = moveTo(r, id, 2, x);
  return move && (move.problem ?? move.kind);
};

test("pups drop a little way alone, further with a friend, and not through walls", () => {
  assert.equal(how(shelves(70, 90, [plain]), 270), "drop");
  assert.equal(how(shelves(120, 90, [plain]), 270), "Too far without a friend to hold on to");
  assert.equal(how(shelves(120, 90, [plain, plain]), 270), "hang");
  assert.equal(how(shelves(120, 90, [heavy, plain]), 270), "Too heavy to hold");
  assert.equal(how(shelves(120, 90, [plain, baby]), 270), "Too far without a friend to hold on to");
  assert.equal(how(shelves(70, 90, [plain], [{ type: "wall", x: 280, y: 635, width: 80, height: 10 }]), 270), null);
});

test("noodles drop and get up twice as far as the others", () => {
  const noodle: PupKind = { color: 0, special: "noodle" };
  assert.deepEqual([plain, noodle].map((kind) => how(shelves(150, 90, [kind]), 270)), ["Too far without a friend to hold on to", "drop"]);
  assert.equal(how(shelves(170, 90, [noodle]), 270), "Too far without a friend to hold on to");
  // Let down by a friend, and the arrow under it still works
  const r = shelves(330, 90, [noodle, plain]);
  const down = moveTo(r, 1, 2, 270)!;
  assert.equal(down.kind, "hang");
  r.go(1, down);
  assert.equal(fall(r, 1)?.surface, 2);
  assert.equal(moveTo(shelves(330, 90, [plain, plain]), 1, 2, 270)?.below, undefined);
  // One friend lifts it as high as two lift anybody else, and it still needs that one
  assert.equal(how(shelves(-140, 0, [noodle, plain]), 230), "boost");
  assert.equal(how(shelves(-140, 0, [noodle]), 230), "Needs a friend to stand on");
  assert.equal(how(shelves(-280, 0, [noodle, plain, plain]), 230), "boost");
  assert.equal(how(shelves(-300, 0, [noodle, plain, plain]), 230), "Too high");
});

test("a pup dragged past the edge hangs from its friend until it is told to let go", () => {
  const r = shelves(120, 90, [plain, plain]);
  const plate = r.surfaces[1]!;
  plate.pad = { id: 1, by: "weight", need: 2 };
  assert.equal(overEdge(r, 1, { x: 250, y: 575 }), null);
  // It teeters more and more on the way there, and not at all while it still has ledge to walk on
  const close = [235, 250, 265, 284].map((x) => teeters(r, 1, { x, y: 575 })?.close ?? 0);
  assert.ok(close[0] === 0 && close[1]! > 0 && close[2]! > close[1]! && close[2]! < 1 && close[3] === 1, String(close));
  const over = overEdge(r, 1, { x: 285, y: 575 })!;
  r.go(1, over);
  r.advance(300);
  const [pup, friend] = [r.pup(1), r.pup(2)];
  assert.deepEqual([over.kind, pup.dangles, friend.x, r.weightOn(1)], ["hang", 2, 243, 1]);
  assert.ok(pup.x > 255 && pup.y > 600 && dist(pup, friend) < 60);
  assert.ok(r.links.some((l) => l.includes(1) && l.includes(2)));
  assert.equal(r.canDrag(2), false);
  const up = r.clone();
  up.go(1, back(up, 1)!);
  assert.deepEqual([up.pup(1).dangles, up.pup(1).y, up.weightOn(1)], [undefined, 570, 2]);
  r.go(1, fall(r, 1)!);
  assert.deepEqual([r.pup(1).surface, r.pup(1).dangles, r.canDrag(2)], [2, undefined, true]);
});

test("a pup hangs over nothing, but can't let go there", () => {
  const r = shelves(200, 90, [plain, plain]);
  r.go(1, over(r, 1, 1)!);
  assert.equal(r.pup(1).dangles, 2);
  assert.equal(fall(r, 1), null);
  assert.equal(whyStays(r, 1), "Too far to drop");
  // Nobody is told why about a pup that can be let go of, or that isn't hanging
  const low = shelves(120, 90, [plain, plain]);
  low.go(1, over(low, 1, 1)!);
  assert.deepEqual([whyStays(low, 1), whyStays(low, 2)], [null, null]);
  const alone = shelves(200, 250, [plain, plain]);
  alone.go(1, over(alone, 1, 1)!);
  assert.equal(whyStays(alone, 1), "Nothing under it to land on");
});

test("a ladder is only explained when nothing in front of it is tapped", () => {
  const level = LEVELS.find((l) => l.ladder)!;
  const [a, b] = level.ladder!;
  const p = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
  const name = (l: typeof level) => explain(new Round(l), p, 10)?.name;
  assert.equal(name(level), "Ladder");
  assert.equal(name({ ...level, dust: [p] }), "Stardust");
});

test("a pup doesn't let go of its friend to reach something close", () => {
  const r = shelves(50, 90, [plain, plain]);
  const move = over(r, 1, 1)!;
  assert.deepEqual([move.kind, move.friend?.id], ["drop", 2]);
  r.go(1, move);
  assert.ok(r.neighbours(1).includes(2));
});

test("pups pull a linked friend up, but not a heavy one, and babies can't", () => {
  const pull = (lower: PupKind, upper: PupKind) => {
    const r = shelves(40, 90, []);
    const id = r.land(245, 615, 2, lower);
    r.land(235, 580, 1, upper);
    const m = moveTo(r, id, 1, 240);
    if (m && !m.problem) r.go(id, m);
    return m && [m.problem ?? m.kind, r.pup(id).surface];
  };
  assert.deepEqual(pull(plain, plain), ["pull", 1]);
  assert.deepEqual(pull(plain, heavy), ["pull", 1]);
  assert.deepEqual(pull(heavy, plain), ["Too heavy to pull up", 2]);
  assert.deepEqual(pull(plain, baby), ["Too heavy for a baby", 2]);
});

test("no arm reaches through a wall in a puzzle, only through an opening", () => {
  const between = (...walls: Array<[y: number, height: number]>) => {
    const r = shelves(0, 120, [], walls.map(([y, height]) => ({ type: "wall", x: 260, y, width: 8, height })));
    const [a, b] = [r.land(243, 580, 1, plain), r.land(277, 580, 2, plain)];
    return r.neighbours(a).includes(b);
  };
  assert.equal(between(), true);
  assert.equal(between([570, 80]), false);
  assert.equal(between([544, 40], [596, 40]), true);
});

test("pups lift each other, but not a heavy one", () => {
  assert.equal(how(shelves(-70, 0, [plain]), 230), "Needs a friend to stand on");
  assert.equal(how(shelves(-70, 0, [plain, heavy]), 230), "boost");
  assert.equal(how(shelves(-70, 0, [heavy, plain]), 230), "Too heavy to lift");
  assert.equal(how(shelves(-140, 0, [plain, plain]), 230), "Needs one more friend underneath");
  assert.equal(how(shelves(-140, 0, [plain, plain, plain]), 230), "boost");
  assert.equal(how(shelves(-220, 0, [plain, plain, plain]), 230), "Too high");
});

test("goo sets on what it hits, goes along with it, and isn't a pup", () => {
  const r = new Round(levels.find(({ name }) => name === "Hitch a Lift")!);
  const wall = r.surfaces.findIndex((s) => s.type === "wall" && s.slides && !s.bouncy && s.y > 820);
  const pups = r.pups.length;
  const ledge = r.splat(300, 830, wall);
  assert.deepEqual([ledge.type, ledge.y, r.pups.length], ["platform", 830, pups]);
  r.land(300, 800, r.surfaces.length - 1, plain);
  const rider = r.pups.at(-1)!;
  const apart = [ledge.y - r.surfaces[wall]!.y, rider.y - ledge.y];
  r.land(185, 790, r.surfaces.findIndex((s) => s.pad), heavy);
  r.advance(100);
  assert.ok(ledge.y < 780);
  assert.deepEqual([ledge.y - r.surfaces[wall]!.y, rider.y - ledge.y].map((n) => +n.toFixed(3)), apart);
  assert.equal(r.splat(244, 730, 1).type, "rope");
  r.miss({ color: 0, special: "goo" });
  assert.equal(r.dizzy.length, 0);
});

test("a crowd plate counts a heavy pup twice", () => {
  const r = new Round(levels.find(({ name }) => name === "Pile On")!);
  const plate = r.surfaces.findIndex((s) => s.pad);
  r.land(160, 790, plate, plain);
  r.land(200, 790, plate, plain);
  assert.equal(r.stage.pressed.size, 0);
  r.land(220, 790, plate, heavy);
  assert.deepEqual([r.weightOn(plate), r.stage.pressed.size], [4, 1]);
});

test("a magnet pup pulls pieces of its own colour along their rail and pushes the others", () => {
  const magnets = (color: 0 | 1, x: number) => {
    const r = new Round(readLevel({
      name: "rail", puzzle: true, helmets: 1, par: 1, goals: [{ x: 60, y: 100 }], magnets: [], colors: [color],
      surfaces: [{ type: "platform", x: 200, y: 600, width: 60, height: 10 }, { type: "platform", x: 290, y: 600, width: 50, height: 10, rail: { color: 0, x, y: 0 } }],
    }));
    r.land(200, 580, 1, { color });
    r.advance(200);
    return r.surfaces[2]!.x;
  };
  assert.ok(magnets(0, -60) < 290);
  assert.ok(magnets(1, 60) > 290);
  assert.deepEqual([magnets(1, -60), magnets(0, 60)], [290, 290]);
});

test("no level needs more than five pups", () => {
  for (const level of levels) assert.ok(level.helmets <= 5, level.name);
});

test("no tentacle crosses a wall, in any level", () => {
  const shoulder = (at: { x: number; y: number }) => ({ at, under: { x: at.x, y: at.y + 13 } });
  let through = 0;
  for (const level of LEVELS.filter(({ name }) => WAYS[name])) {
    const way = WAYS[level.name]!;
    // Baby levels list speeds, and puzzles list steps
    const rounds = level.puzzle ? way.map((_, i) => follow(new Round(level), way.slice(0, i + 1))) : [replay(level, (way as unknown as number[][]).map(([angle, speed, wait]) => ({ shot: { angle: angle!, speed: speed! }, wait: wait! })))];
    for (const r of rounds) for (const [a, b] of r.links) {
      const [p, q] = r.ends(a, b).map(shoulder) as [ReturnType<typeof shoulder>, ReturnType<typeof shoulder>];
      const path = armPath(r.stage, p, q, [p.at, p.under, q.under, q.at]);
      assert.ok(path && clearsWalls(r.stage, path), `${level.name}: ${a} to ${b}`);
      if (path.length !== 4) through++;
    }
  }
  assert.ok(through > 20);
});

test("a wall between two pups keeps them apart, and a hole in it lets an arm through", () => {
  const link = (more: SurfaceDef[], puzzle: boolean) => {
    const r = new Round(readLevel({
      name: "wall", puzzle, helmets: 1, par: 1, goals: [{ x: 60, y: 100 }],
      surfaces: [{ type: "platform", x: 200, y: 600, width: 30, height: 10 }, { type: "platform", x: 250, y: 600, width: 30, height: 10 }, ...more],
    }));
    r.land(200, 580, 1, plain);
    r.land(250, 580, 2, plain);
    return r.links.length;
  };
  const at = new Round(readLevel({ name: "y", helmets: 1, par: 1, goals: [{ x: 60, y: 100 }], surfaces: [{ type: "platform", x: 200, y: 600, width: 30, height: 10 }] }));
  at.land(200, 580, 1, plain);
  const { y } = at.pups[0]!;
  for (const puzzle of [true, false]) {
    assert.equal(link([], puzzle), 1);
    assert.equal(link([{ type: "wall", x: 225, y, width: 8, height: 90 }], puzzle), 0);
    assert.equal(link([{ type: "wall", x: 225, y: y - 31, width: 8, height: 50 }, { type: "wall", x: 225, y: y + 31, width: 8, height: 50 }], puzzle), 1);
  }
});

test("a pup turns to the side that all its tentacles go to", () => {
  const side = (xs: number[], now = 0) => sideOf({ x: 100, y: 0 }, xs.map((x) => ({ x, y: 0 })), now);
  assert.deepEqual([side([140, 120]), side([60, 80]), side([60, 140]), side([140]), side([])], [1, -1, 0, 0, 0]);
  // One straight overhead is on neither side, and a small step doesn't turn it back
  assert.deepEqual([side([140, 100]), side([140, 104]), side([140, 104], 1)], [0, 0, 1]);
});

/** A puzzle with one ledge high up, one lower down to the right, and a ladder. */
const roped = () => new Round(readLevel({
  name: "roped", puzzle: true, helmets: 3, par: 3, specials: ["line", null, null], goals: [{ x: 420, y: 420 }],
  surfaces: [{ type: "platform", x: 250, y: 500, width: 60, height: 10 }, { type: "platform", x: 342, y: 620, width: 60, height: 10 }, { type: "platform", x: 420, y: 450, width: 30, height: 10 }],
  ladder: [{ x: 395, y: 560 }, { x: 395, y: 1070 }],
}));

test("a launched rope hooks on to a ledge, hangs past its nearer end, and pups climb it and step off", () => {
  const r = roped();
  const at = r.surfaces.findIndex((s) => s.type === "platform" && s.x === 250);
  const rope = r.set(r.launch(), 265, 480, at)!;
  assert.equal(rope.type, "rope");
  assert.ok(rope.x > 280 && rope.x < 295, "it hangs next to the right end");
  assert.equal(r.set({ color: 0, special: "line" }, 100, 100, r.surfaces.findIndex((s) => s.type === "home")), null);
  const id = r.land(rope.x, 590, r.surfaces.indexOf(rope), r.launch());
  const up = moveTo(r, id, at, 250)!;
  assert.deepEqual([up.kind, up.problem], ["hop", undefined]);
  const off = moveTo(r, id, at + 1, 330)!;
  assert.deepEqual([off.kind, off.problem], ["hop", undefined]);
  r.go(id, off);
  assert.equal(r.pup(id).surface, at + 1);
  assert.ok(r.neighbours(id).includes(ORIGIN), "from there it holds on to the ladder");
});
