import test from "node:test";
import { addDust, bestStars, buyHint, buyOutfit, caught, discovered, dust, hasHint, hasOutfit, keepFind, load, meet, met, owned, recordStars, resetProgress, save, setOutfit } from "../src/view/storage.ts";
import { worlds } from "../src/view/library.ts";
import assert from "node:assert/strict";
import { PARTS } from "../src/core/parts.ts";
import { explain } from "../src/core/explain.ts";
import { crewRoles, jobOf, typeOf, typesAmong } from "../src/core/pupTypes.ts";
import { GOAL, ORIGIN, Round, dist } from "../src/core/Round.ts";
import { type Shot, Steady, pointAt, pullBack, pullFor, speedOf, startFlight, stepFlight } from "../src/core/flight.ts";
import { assist } from "../src/core/assist.ts";
import { AROUND, BEATS, LIFE, ON_CHART, SIGHTINGS, type Animal, beatAt, chartDepth, startOf } from "../src/core/dive.ts";
import { LAUNCH, PART_REACH, PUP, REACH, WORLD, isThing, sidesOf } from "../src/core/rules.ts";
import { readLevel } from "../src/core/levelFile.ts";
import { LEVELS, WORLDS } from "../src/core/levels.ts";
import { HINT_PRICE, ITEMS } from "../src/core/shop.ts";
import { dustReach, parcelFor } from "../src/core/dust.ts";
import { play } from "../src/core/sim.ts";
import { Stage } from "../src/core/Stage.ts";
import type { LevelData, PupKind } from "../src/core/types.ts";

const level: LevelData = {
  name: "test",
  gravity: { x: 0, y: 1 },
  launcher: { x: 0, y: 500 },
  helmets: 6,
  par: 4,
  origin: { x: 0, y: 467 },
  goals: [{ x: 620, y: 467 }],
  surfaces: [
    { type: "platform", x: 310, y: 510, width: 600, height: 20 },
    { type: "wall", x: 900, y: 300, width: 20, height: 600 },
    { type: "platform", x: 310, y: 510, width: 100, height: 20, sticky: true },
  ],
};

function land(r: Round, x: number) {
  r.launch();
  return r.land(x, 480, 0);
}

test("a pup links to a neighbouring pup before the lineup or the sleeper is in reach", () => {
  const r = new Round(level);
  r.launch();
  r.land(280, 480, 2);
  assert.equal(r.links.length, 0);
  r.launch();
  r.land(340, 480, 2);
  assert.deepEqual(r.links, [[1, 2]]);
  assert.equal(r.status, "playing");
});

test("a pup in reach of the lineup links at once and walks towards the other", () => {
  const r = new Round(level);
  land(r, 62);
  assert.deepEqual(r.neighbours(ORIGIN), [1]);
  assert.ok(r.at(1).x > 55);
  land(r, 558);
  assert.deepEqual(r.neighbours(GOAL), [2]);
  assert.ok(r.at(2).x < 580);
});

test("a piece of the ship can't reach out, so a pup has to come closer to it", () => {
  const at = (part?: "wheel") => {
    const r = new Round({ ...level, goals: [{ x: 400, y: 467, ...(part && { part }) }], surfaces: [{ ...level.surfaces[0]!, sticky: true }] });
    r.land(400 - (REACH + PART_REACH) / 2, 480, 0);
    return r.neighbours(GOAL).length;
  };
  assert.equal(at(), 1);
  assert.equal(at("wheel"), 0);
});

test("the winning line is made of neighbours in reach of each other", () => {
  const r = new Round({ ...level, goals: [{ x: 300, y: 467 }] });
  while (r.status === "playing") land(r, 60 + r.used * 85);
  assert.equal(r.status, "won");
  assert.equal(r.stars, 2);
  const [path] = r.paths() as [number[]];
  assert.ok(path.length >= 5);
  for (let i = 1; i < path.length; i++) assert.ok(dist(r.at(path[i - 1]!), r.at(path[i]!)) <= REACH);
});

test("a pup out of reach walks over to link", () => {
  const r = new Round(level);
  land(r, 300);
  assert.deepEqual(r.neighbours(ORIGIN), [1]);
});

test("sticky pups never move", () => {
  const r = new Round(level);
  r.launch();
  r.land(300, 480, 2);
  assert.equal(r.at(1).x, 300);
  assert.equal(r.canDrag(1), false);
  r.drag(1, { x: 340, y: 480 });
  assert.equal(r.at(1).x, 300);
});

test("a dragged pup stays put until released", () => {
  const r = new Round(level);
  land(r, 62);
  r.drag(1, { x: 40, y: 300 });
  r.drop();
  assert.equal(r.at(1).x, 40);
  r.release(1);
  assert.ok(r.at(1).x > 55);
});

test("dragging can win after the last pup is used", () => {
  const r = new Round({ ...level, helmets: 1, goals: [{ x: 124, y: 467 }] });
  r.pups.push({ id: 1, surface: 0, x: 20, y: 467, placed: true, kind: { color: 0 } });
  r.queue = [];
  assert.ok(r.out);
  r.drag(1, { x: 62, y: 467 });
  r.drop();
  assert.equal(r.status, "won");
});

test("pups slide on ice, bend towards heavy rocks and get whirled home by black holes", () => {
  const fly = (over: Partial<LevelData>) => {
    const f = startFlight({ x: 100, y: 400 }, { angle: 0, speed: 8 });
    const stage = new Stage({ ...level, ...over });
    for (;;) {
      const e = stepFlight(f, stage);
      if (e?.type === "land" || e?.type === "miss") return { f, e };
    }
  };
  const floor = { type: "platform" as const, x: 400, y: 510, width: 900, height: 20 };
  const dry = fly({ surfaces: [floor] });
  assert.ok(fly({ surfaces: [{ ...floor, ice: true }] }).f.x > dry.f.x + 50);
  assert.ok(fly({ surfaces: [floor, { type: "asteroid", x: 260, y: 250, radius: 30, pull: 0.5 }] }).f.x !== dry.f.x);
  assert.deepEqual(fly({ surfaces: [floor], holes: [{ x: 180, y: 430, radius: 24, pull: 0.5 }] }).e, { type: "miss", whirled: true });
});

test("the sling points at the pointer, and ignores one behind it", () => {
  const at = { x: 0, y: 500 };
  assert.ok(Math.abs(pointAt(at, { x: 100, y: 400 })! + Math.PI / 4) < 1e-9);
  assert.equal(pointAt(at, { x: 20, y: 490 }), null);
  assert.equal(pointAt(at, { x: -20, y: 700 }), null);
  assert.ok(Math.abs(pointAt(at, { x: -100, y: 400 })! + (3 * Math.PI) / 4) < 1e-9);
});

test("pups fly the opposite way to the pull, a longer pull adds power, and pushing forward does nothing", () => {
  const aim = -Math.PI / 4;
  const back = (n: number) => pullBack(aim, { x: -n * Math.SQRT1_2, y: n * Math.SQRT1_2 });
  assert.ok(Math.abs(back(80).pull - 80) < 1e-9);
  assert.ok(Math.abs(back(80).angle - aim) < 1e-9);
  assert.equal(back(900).pull, LAUNCH.PULL);
  assert.deepEqual(back(-50), { angle: aim, pull: 0 });
  // Pulling down from the sling itself leaves little room, and still gets there.
  const down = (n: number, room: number) => pullBack(-Math.PI / 2, { x: 0, y: n }, 300, { left: 300, right: 300, down: room }).pull;
  assert.equal(down(65, 65), LAUNCH.PULL);
  assert.ok(down(40, 65) < LAUNCH.PULL);
  assert.equal(down(10, 65), 10);
  // With room to spare it takes the whole way, so it is finer.
  assert.ok(down(220, 500) < LAUNCH.PULL);
  assert.equal(down(300, 500), LAUNCH.PULL);
  // Every direction gets to full power before the edge of the screen.
  const near = { left: 90, right: 280, down: 70 };
  for (let a = 0; a <= Math.PI; a += 0.1) {
    const [x, y] = [Math.cos(a), Math.sin(a)];
    const far = Math.min(300, near.down / Math.max(1e-6, y), (x < 0 ? near.left : near.right) / Math.abs(x));
    assert.ok(pullBack(0, { x: x * far, y: y * far }, 300, near).pull > LAUNCH.PULL - 1e-6);
  }
  // Whatever the aim was before, the pup goes the opposite way to the pull.
  for (const before of [-0.3, aim, -Math.PI / 2, -2.8]) {
    assert.ok(Math.abs(pullBack(before, { x: 0, y: 40 }).angle + Math.PI / 2) < 1e-9);
    assert.ok(Math.abs(pullBack(before, { x: 60, y: 60 }).angle + (3 * Math.PI) / 4) < 1e-9);
  }
});

test("the aim ignores a shaking hand, keeps up with a quick pull and ends up where the hand stays", () => {
  const frame = 1000 / 60;
  const shaky = new Steady({ x: 0, y: 0 });
  let most = 0;
  for (let i = 1; i < 240; i++) {
    const { x } = shaky.follow({ x: 3 * Math.sin((i * 2 * Math.PI * 9) / 60), y: 0 }, frame);
    if (i > 30) most = Math.max(most, Math.abs(x));
  }
  assert.ok(most < 1, `${most}`);
  const quick = new Steady({ x: 0, y: 0 });
  for (let i = 1; i <= 12; i++) quick.follow({ x: 0, y: i * 20 }, frame);
  assert.ok(quick.at.y > 215, `${quick.at.y}`);
  for (let i = 0; i < 60; i++) quick.follow({ x: 0, y: 240 }, frame);
  assert.ok(Math.abs(quick.at.y - 240) < 0.5);
});

test("the help in puzzles doesn't jump about while the aim creeps along", () => {
  const puzzle = LEVELS.find((l) => l.name === "Tip the Scales")!;
  const { stage } = new Round(puzzle);
  const jumps = (sticks: boolean) => {
    let last: Shot | undefined;
    let n = 0;
    for (let i = 0; i < 200; i++) {
      const shot = assist(stage, { angle: -2.4 + i * 0.008, speed: 19 }, { color: 0 }, sticks ? last : undefined);
      if (last && Math.abs(shot.angle - last.angle) > 0.03) n++;
      last = shot;
    }
    return n;
  };
  assert.ok(jumps(true) < jumps(false), `${jumps(true)} and ${jumps(false)}`);
});

test("a wall with narrow openings bounces pups like one without", () => {
  const wall = (y: number, height: number) => ({ type: "wall" as const, x: 450, y, width: 8, height });
  const after = (y: number, surfaces: LevelData["surfaces"]) => {
    const f = startFlight({ x: 300, y }, { angle: 0, speed: 20 });
    const stage = new Stage({ ...level, surfaces });
    while (stepFlight(f, stage)?.type !== "bounce");
    return [f.vx, f.vy].map((v) => v.toFixed(6));
  };
  // An opening of 12, from 294 to 306
  for (let y = 270; y <= 320; y += 2) assert.deepEqual(after(y, [wall(247, 94), wall(353, 94)]), after(y, [wall(300, 200)]), `${y}`);
});

test("walls bounce pups back", () => {
  const f = startFlight({ x: 300, y: 300 }, { angle: -0.1, speed: 20 });
  const stage = new Stage({ ...level, surfaces: [{ type: "wall", x: 450, y: 300, width: 20, height: 600 }] });
  let bounced = false;
  for (let i = 0; i < 60 && !bounced; i++) bounced = stepFlight(f, stage)?.type === "bounce";
  assert.ok(bounced);
  assert.ok(f.vx < 0);
});

test("the cardinal rule: every pup is always somewhere safe", () => {
  let seed = 3;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const lv of LEVELS) {
    const r = new Round(lv);
    const strays = (lv.sleepers?.length ?? 0) + (lv.space ? lv.goals.length : 0);
    const check = () => {
      const landed = r.pups.filter((p) => !p.twin && !p.stray).length;
      assert.equal(r.queue.length + landed + r.dizzy.length, lv.helmets, `${lv.name}: a pup went missing`);
      assert.ok(r.pups.filter((p) => p.stray).length <= strays);
    };
    while (r.status === "playing" && !r.out) {
      const f = startFlight(lv.launcher, { angle: -0.2 - rand() * 2.75, speed: 6 + rand() * 16 }, r.queue[0]);
      const kind = r.launch();
      for (;;) {
        r.tick(false);
        const e = stepFlight(f, r.stage);
        if (e?.type !== "land" && e?.type !== "miss") continue;
        if (e.type === "miss" && e.soft) r.rejoin(kind);
        else if (e.type === "miss") r.miss();
        else if (r.surfaces[e.surface]!.type === "home") r.rejoin(kind);
        else r.land(f.x, f.y, e.surface, kind);
        break;
      }
      check();
      r.advance(300);
      check();
    }
  }
});

const floor = { type: "platform" as const, x: 400, y: 510, width: 900, height: 20 };

test("a pup that misses from low down goes back to the lineup, and from higher up it gets dizzy", () => {
  const open: LevelData = { ...level, launcher: { x: 300, y: 1015 }, goals: [{ x: 60, y: 100 }], surfaces: [{ type: "platform", x: 60, y: 130, width: 40, height: 20 }], dust: [] };
  const up = (lv: LevelData, speed: number) => play(new Round(lv), { angle: -Math.PI / 2, speed });
  const low = up(open, 5);
  assert.deepEqual([low.remaining, low.dizzy.length, low.used], [open.helmets, 0, 0]);
  const high = up(open, 20);
  assert.deepEqual([high.remaining, high.dizzy.length, high.used], [open.helmets - 1, 1, 1]);
  // Stardust picked up on the way is kept, so that launch counts
  const dusty = up({ ...open, dust: [{ x: 300, y: 1000 }] }, 5);
  assert.deepEqual([dusty.remaining, dusty.dust.size, dusty.used], [open.helmets, 1, 1]);
  // What isn't a pup has nowhere to walk
  const goo = up({ ...open, specials: ["goo"] }, 5);
  assert.deepEqual([goo.remaining, goo.dizzy.length], [open.helmets - 1, 0]);
  // Being whirled is dizzying at any height
  const whirled = up({ ...open, holes: [{ x: 300, y: 960, radius: 20, pull: 0.1 }] }, 8);
  assert.equal(whirled.dizzy.length, 1);
});

function flight(over: Partial<LevelData>, kind?: PupKind, angle = 0, speed = 8) {
  const stage = new Stage({ ...level, ...over });
  const f = startFlight({ x: 100, y: 400 }, { angle, speed }, kind);
  const seen: string[] = [];
  for (;;) {
    stage.tick();
    const e = stepFlight(f, stage);
    if (e) seen.push(e.type);
    if (e?.type === "land" || e?.type === "miss") return { f, e, seen };
  }
}

test("trampolines throw pups back up, and wormholes move them", () => {
  assert.ok(flight({ surfaces: [{ ...floor, x: 200, width: 200, bouncy: true }, { ...floor, y: 700, width: 1600 }] }).seen.includes("bounce"));
  const warped = flight({ surfaces: [{ ...floor, width: 1600 }], wormholes: [[{ x: 180, y: 415 }, { x: 480, y: 200 }]] });
  assert.ok(warped.seen.includes("warp"));
  assert.ok(warped.f.x > 480);
});

test("magnets pull their own colour and push others; heavy pups ignore wind", () => {
  const magnets = [{ x: 260, y: 300, color: 0, pull: 0.5 }];
  const own = flight({ surfaces: [floor], magnets }, { color: 0 });
  const other = flight({ surfaces: [floor], magnets }, { color: 1 });
  assert.notEqual(own.f.x, other.f.x);
  const windy = { surfaces: [floor], gravity: { x: 0.5, y: 1 } };
  assert.ok(flight(windy, { color: 0 }).f.x > flight(windy, { color: 0, special: "heavy" }).f.x + 20);
});

test("a gust only blows part of the time", () => {
  const stage = new Stage({ ...level, gust: { x: -1, calm: 10, blow: 5 } });
  const wind = Array.from({ length: 15 }, () => (stage.tick(), stage.gust));
  assert.equal(wind.filter((w) => w !== 0).length, 5);
});

test("pups ride moving platforms, and links let go when stretched too far", () => {
  const r = new Round({ ...level, goals: [{ x: 5000, y: 0 }], surfaces: [{ ...floor, x: 60, width: 40, move: { x: 300, y: 0, period: 400 } }] });
  land(r, 60);
  assert.equal(r.links.length, 1);
  r.advance(100);
  assert.ok(Math.abs(r.pups[0]!.x - 360) < 9);
  assert.equal(r.links.length, 0);
});

test("crumbling platforms give way, their pup ends up dizzy, and they grow back", () => {
  const r = new Round({ ...level, surfaces: [{ ...floor, crumble: true }] });
  land(r, 300);
  r.advance(730);
  assert.equal(r.pups.length, 0);
  assert.equal(r.dizzy.length, 1);
  assert.ok(r.surfaces[0]!.gone);
  r.advance(300);
  assert.ok(!r.surfaces[0]!.gone);
});

test("beams keep pups from linking, and only while they shine", () => {
  const beam = { from: { x: 40, y: 0 }, to: { x: 40, y: 700 } };
  const still = { ...floor, sticky: true };
  const always = new Round({ ...level, surfaces: [still], beams: [beam] });
  land(always, 62);
  assert.equal(always.links.length, 0);
  const blinking = new Round({ ...level, surfaces: [still], beams: [{ ...beam, blink: [50, 50] }] });
  land(blinking, 62);
  assert.equal(blinking.links.length, 0);
  blinking.advance(60);
  assert.equal(blinking.links.length, 1);
});

test("a pup on the button opens the door", () => {
  const r = new Round({ ...level, surfaces: [{ ...floor, x: 300, width: 70, button: 1 }, { type: "wall", x: 600, y: 300, width: 20, height: 600, door: 1 }] });
  assert.ok(!r.surfaces[1]!.open);
  land(r, 300);
  assert.ok(r.surfaces[1]!.open);
});

test("special pups: lanky ones reach further, splitters are two, sticky ones cling to walls", () => {
  const far = { ...level, surfaces: [{ ...floor, sticky: true }] };
  const long = new Round(far);
  long.land(92, 480, 0, { color: 0, special: "long" });
  assert.equal(long.links.length, 1);
  const plain = new Round(far);
  plain.land(92, 480, 0);
  assert.equal(plain.links.length, 0);
  const split = new Round(far);
  split.land(300, 480, 0, { color: 0, special: "split" });
  assert.equal(split.pups.length, 2);
  const wall = { type: "wall" as const, x: 300, y: 300, width: 20, height: 600 };
  assert.equal(flight({ surfaces: [wall] }, { color: 0, special: "sticky" }).e.type, "land");
});

test("babies fly much farther, keep bouncing, and link only up close", () => {
  const baby: PupKind = { color: 0, special: "baby" };
  const range = (kind: PupKind) => {
    const f = startFlight({ x: 60, y: 1000 }, { angle: -Math.PI / 2, speed: 16 }, kind);
    const stage = new Stage({ ...level, surfaces: [] });
    let top = f.y;
    let edges = 0;
    f.vx = 14;
    for (let e = null as ReturnType<typeof stepFlight>; e?.type !== "miss";) {
      e = stepFlight(f, stage);
      top = Math.min(top, f.y);
      if (e?.type === "edge") edges++;
    }
    return { high: 1000 - top, edges };
  };
  const [small, plain] = [range(baby), range({ color: 0 })];
  assert.ok(small.high > plain.high * 1.6, `${small.high} against ${plain.high}`);
  assert.ok(small.edges > plain.edges);
  const gap = (x: number, kind: PupKind) => {
    const r = new Round({ ...level, surfaces: [{ ...floor, sticky: true }] });
    r.land(x, 480, 0, kind);
    return r.links.length;
  };
  assert.equal(gap(58, baby), 0);
  assert.equal(gap(58, { color: 0 }), 1);
  assert.equal(gap(42, baby), 1);
  // Being lanky can't make up for a baby's.
  const r = new Round({ ...level, surfaces: [{ ...floor, sticky: true }] });
  r.land(92, 480, 0, { color: 0, special: "long" });
  r.land(162, 480, 0, baby);
  assert.equal(r.neighbours(2).length, 0);
});

test("pups grab vines and ropes in passing, climb to link, and never leave the ends", () => {
  for (const type of ["vine", "rope"] as const) {
    const hanging = { type, x: 180, y: 380, width: 10, height: 300 };
    const { e, f } = flight({ surfaces: [hanging] });
    assert.equal(e.type, "land");
    assert.ok(Math.abs(f.x - hanging.x) <= PUP.RADIUS);

    const far = { ...level, goals: [{ x: 180, y: -400 }], origin: { x: 135, y: 545 } };
    const r = new Round({ ...far, surfaces: [hanging] });
    const id = r.land(f.x, 260, 0);
    assert.equal(r.at(id).x, hanging.x);
    assert.ok(r.at(id).y > 350, "it climbs down to the lineup");
    assert.deepEqual(r.neighbours(ORIGIN), [id]);
    r.drag(id, { x: 500, y: -900 });
    assert.deepEqual([r.at(id).x, r.at(id).y], [180, 230 + PUP.RADIUS]);
    r.drag(id, { x: 0, y: 5000 });
    assert.deepEqual([r.at(id).x, r.at(id).y], [180, 530 - PUP.RADIUS]);

    const stuck = new Round({ ...far, surfaces: [{ ...hanging, sticky: true }] });
    assert.equal(stuck.at(stuck.land(f.x, 260, 0)).y, 260);
    const pair = new Round({ ...far, surfaces: [hanging] });
    pair.land(180, 300, 0, { color: 0, special: "split" });
    assert.ok(dist(pair.at(1), pair.at(2)) > 25);
  }
});

test("sleepers wake only when an awake pup links to them", () => {
  const r = new Round({ ...level, sleepers: [{ x: 95, y: 440, surface: 0 }, { x: 150, y: 440, surface: 0 }] });
  assert.equal(r.links.length, 0);
  assert.ok(r.pups.every((p) => p.asleep));
  land(r, 55);
  assert.ok(r.pups.every((p) => !p.asleep));
});

test("a new bubble costs a star but never a pup", () => {
  const r = new Round({ ...level, goals: [{ x: 120, y: 467 }], bubble: 100 });
  r.launch();
  r.advance(250);
  assert.equal(r.newBubbles, 2);
  r.land(60, 480, 0);
  assert.equal(r.status, "won");
  assert.equal(r.stars, 1);
});

test("items: pick-me-up, bridge, freeze, big hug and goo boots do what they say", () => {
  const far: LevelData = { ...level, goals: [{ x: 700, y: 467 }], surfaces: [{ type: "platform", x: 310, y: 510, width: 600, height: 20, sticky: true }] };
  // Pick-me-up
  const r = new Round(far);
  r.wear("sticky");
  r.miss(r.launch());
  r.miss(r.launch());
  assert.equal(r.dizzy.length, 2);
  assert.deepEqual(r.revive(), [{ color: 0, special: undefined, boost: undefined }, { color: 1, special: undefined, boost: undefined }]);
  assert.equal(r.dizzy.length, 0);
  assert.equal(r.remaining, far.helmets);
  assert.deepEqual(r.revive(), []);

  // A hug joins pups that are too far apart, for the rest of the level.
  land(r, 85);
  land(r, 170);
  assert.equal(r.links.length, 0);
  r.bigHug();
  const held = r.links.length;
  assert.ok(held > 0);
  for (let i = 0; i < 5000; i++) r.tick();
  assert.equal(r.links.length, held);
  assert.equal(r.clone().hug, true);

  // Bridge
  assert.equal(r.bridgeFits({ x: 310, y: 505 }), false);
  assert.equal(r.bridgeFits({ x: 310, y: 300 }), true);
  const before = r.clone();
  r.bridge({ x: 310, y: 300 });
  assert.equal(r.surfaces.length, before.surfaces.length + 1);

  // Freeze
  const moving = new Round({ ...level, surfaces: [{ ...level.surfaces[0]!, move: { x: 50, y: 0, period: 100 } }] });
  moving.freeze();
  const { x } = moving.surfaces[0]!;
  for (let i = 0; i < 600; i++) moving.tick();
  assert.equal(moving.surfaces[0]!.x, x);
  for (let i = 0; i < 10; i++) moving.tick();
  assert.notEqual(moving.surfaces[0]!.x, x);

  // Goo boots hold on to ice.
  const icy = new Stage({ ...level, surfaces: [{ type: "platform", x: 310, y: 510, width: 600, height: 20, ice: true }] });
  const f = startFlight({ x: 100, y: 400 }, { angle: 0, speed: 8 }, { color: 0, boost: "sticky" });
  let e = stepFlight(f, icy);
  while (!e) e = stepFlight(f, icy);
  assert.equal(e.type, "land");
});

test("a parasail falls slowly and goes where it is steered", () => {
  const fly = (steer: number, boost?: "glide") => {
    const stage = new Stage({ ...level, surfaces: [] });
    const f = startFlight({ x: 300, y: 200 }, { angle: -1.2, speed: 8 }, { color: 0, boost });
    f.steer = steer;
    const xs = [f.x];
    while (stepFlight(f, stage)?.type !== "miss") xs.push(f.x);
    return { ticks: f.ticks, x: xs[Math.min(xs.length - 1, 80)]! };
  };
  assert.ok(fly(0, "glide").ticks > fly(0).ticks * 1.5);
  assert.ok(fly(-1, "glide").x < fly(0, "glide").x - 100);
  assert.ok(fly(1, "glide").x > fly(0, "glide").x + 100);
});

test("every level has stardust, and in all but the puzzles a launch can reach each speck", () => {
  for (const l of LEVELS) {
    const r = new Round(l);
    assert.ok(r.specks.length >= (l.puzzle ? 1 : 4), l.name);
    // Some of it in puzzles takes more than a launch: the perfect ways in levels.test.ts pick all of it up
    if (l.puzzle) continue;
    const left = new Set(r.specks);
    for (let deg = -168; deg <= -12 && left.size; deg += 2) for (let speed = 5; speed <= 22 && left.size; speed += 0.5) {
      const stage = new Stage(l);
      const f = startFlight(l.launcher, { angle: (deg * Math.PI) / 180, speed }, r.queue[0]);
      for (;;) {
        stage.tick();
        const e = stepFlight(f, stage);
        for (const s of left) if (dist(s, f) < dustReach(l)) left.delete(s);
        if (e?.type === "land" || e?.type === "miss") break;
      }
    }
    assert.equal(left.size, 0, l.name);
  }
});

test("every sleeping pup has to be linked, and they never link to each other", () => {
  const goals = [{ x: 160, y: 467 }, { x: 220, y: 467 }];
  const r = new Round({ ...level, goals });
  assert.equal(r.links.length, 0);
  assert.ok(dist(goals[0]!, goals[1]!) < REACH);
  r.launch();
  r.land(105, 480, 0);
  assert.ok(!r.links.some(([a, b]) => a <= GOAL && b <= GOAL));
  assert.equal(r.status, "playing");
  while (r.status === "playing" && !r.out) land(r, 40 + r.used * 48);
  assert.equal(r.status, "won");
  assert.equal(r.paths().length, 2);
  assert.ok(!r.links.some(([a, b]) => a <= GOAL && b <= GOAL));
});

test("platforms let pups through from below and catch them from above", () => {
  const { f, e, seen } = flight({ surfaces: [{ ...floor, x: 100, y: 300, width: 200 }] }, undefined, -Math.PI / 2, 20);
  assert.equal(e.type, "land");
  assert.ok(f.y < 300);
  assert.deepEqual(seen, ["land"]);
});

test("the sides of the screen bounce pups back", () => {
  const { f, seen } = flight({ surfaces: [{ ...floor, y: 900, width: 2000 }] }, undefined, Math.PI * 0.95, 20);
  assert.ok(seen.includes("edge"));
  assert.ok(f.x >= PUP.RADIUS && f.x <= WORLD.WIDTH - PUP.RADIUS);
});

test("a level can have its sides closer together", () => {
  const { f, seen } = flight({ sides: [90, 540], surfaces: [{ ...floor, y: 900, width: 2000 }] }, undefined, Math.PI * 0.95, 20);
  assert.ok(seen.includes("edge"));
  assert.ok(f.x >= 90 + PUP.RADIUS && f.x <= 540 - PUP.RADIUS);
});

test("no item is hidden in more than one level, and each can be caught", () => {
  const hiding = LEVELS.flatMap(({ find }) => find ?? []);
  assert.equal(new Set(hiding).size, hiding.length);
  assert.ok(hiding.every((id) => ITEMS.some((i) => i.id === id)));
  for (const l of LEVELS.filter(({ find }) => find)) {
    const at = parcelFor(l)!;
    assert.ok(at, `${l.name} has no room for its parcel`);
    const [left, right] = sidesOf(l);
    assert.ok(at.x > left && at.x < right);
  }
});

test("the kit is empty to begin with, and a found item can then be bought", () => {
  resetProgress();
  assert.ok(ITEMS.every(({ id }) => owned(id) === 0 && !discovered(id)));
  keepFind("goo");
  assert.deepEqual([owned("goo"), discovered("goo"), caught("goo"), discovered("hug")], [1, true, true, false]);
  resetProgress();
  assert.equal(discovered("goo"), false);
});

test("a saved game with an item that is no longer in the game still works", () => {
  resetProgress();
  save("found", ["mega", "goo"]);
  save("bag", { mega: 2, goo: 1 });
  assert.deepEqual(ITEMS.filter(({ id }) => discovered(id)).map(({ id }) => id), ["goo"]);
  assert.equal(owned("goo"), 1);
  const { find: _, ...file } = WORLDS[0]!.files[0]!;
  save("drafts", [{ id: "old", world: WORLDS[0]!.id, at: 0, file: { ...file, find: "mega" } }]);
  assert.equal(worlds()[0]!.entries[0]!.id, "old");
  assert.equal(worlds()[0]!.entries[0]!.file.find, undefined);
  save("drafts", []);
  resetProgress();
});

test("the lost crew has every job on the list, and each new sort of pup is in the very next level", () => {
  const { files } = WORLDS[0]!;
  const lost = files.flatMap(({ goals }) => goals.map(jobOf));
  for (const { name, kinds } of crewRoles(lost.length)) assert.equal(lost.filter((n) => n === name).length, kinds.length, name);
  const found = new Set(["Regular"]);
  files.forEach((file, i) => {
    const jobs = (f: typeof file) => new Set(new Round(LEVELS[files.indexOf(f)]!).queue.filter((kind) => !isThing(kind)).map(({ color, special }) => (f.magnets && !special ? "Magnet" : jobOf({ crew: special as "long" }))));
    for (const job of jobs(file)) assert.ok(found.has(job), `${job} is in ${file.name} before one was found`);
    for (const job of file.goals.map(jobOf)) {
      if (!found.has(job) && files[i + 1]) assert.ok(jobs(files[i + 1]!).has(job), `${job} is missing after ${file.name}`);
      found.add(job);
    }
  });
});

test("three stars take everything there is with the fewest pups", () => {
  const r = new Round({ ...level, par: 9 });
  r.status = "won";
  r.used = 9;
  assert.equal(r.stars, 2);
  r.specks.forEach((_, i) => r.dust.add(i));
  assert.equal(r.stars, 3);
  r.parcel = { x: 0, y: 0 };
  assert.equal(r.stars, 2);
  r.used = 10;
  assert.equal(r.stars, 1);
});

test("a hint costs stardust once, and only for its own level", () => {
  resetProgress();
  addDust(HINT_PRICE - 1);
  assert.equal(buyHint("Leg Up"), false);
  assert.deepEqual([dust(), hasHint("Leg Up")], [HINT_PRICE - 1, false]);
  addDust(3);
  assert.equal(buyHint("Leg Up"), true);
  assert.deepEqual([dust(), hasHint("Leg Up"), hasHint("Bonk")], [2, true, false]);
  resetProgress();
  assert.equal(hasHint("Leg Up"), false);
});

test("outfits cost stardust, and one worn since they were free is kept", () => {
  resetProgress();
  assert.equal(buyOutfit("party"), false);
  addDust(12);
  assert.equal(buyOutfit("party"), true);
  assert.deepEqual([dust(), hasOutfit("party"), hasOutfit("bow")], [2, true, false]);
  save("outfit", "bow");
  setOutfit("none");
  assert.ok(hasOutfit("bow"));
  resetProgress();
  assert.equal(hasOutfit("party"), false);
});

test("everything in every level can be tapped to find out what it is", () => {
  const names = new Set<string>();
  // Pieces that the level builder has and no level uses right now
  const rare = readLevel({
    name: "rare", helmets: 1, par: 1, goals: [{ x: 90, y: 300 }],
    surfaces: [
      { type: "platform", x: 90, y: 335, width: 80, height: 14 }, { type: "asteroid", x: 500, y: 300, radius: 40, pull: 0.5 }, { type: "wall", x: 300, y: 300, width: 16, height: 80, door: 1 },
      { type: "platform", x: 90, y: 500, width: 80, height: 14, button: 1 }, { type: "platform", x: 300, y: 500, width: 80, height: 14, crumble: true },
      { type: "asteroid", x: 500, y: 900, radius: 40 }, { type: "vine", x: 440, y: 400, height: 90 }, { type: "platform", x: 90, y: 620, width: 80, height: 14, sticky: true },
      { type: "platform", x: 300, y: 620, width: 80, height: 14, bouncy: true }, { type: "platform", x: 200, y: 400, width: 80, height: 14, move: { x: 40, y: 0, period: 400 } },
      { type: "platform", x: 440, y: 600, width: 60, height: 14, ice: true },
    ],
    wormholes: [[{ x: 90, y: 700 }, { x: 300, y: 700 }]], magnets: [{ x: 500, y: 700, color: 0, pull: 0.2 }], holes: [{ x: 500, y: 500, radius: 20, pull: 0.2 }],
    beams: [{ from: { x: 60, y: 850 }, to: { x: 260, y: 850 } }], comets: [{ from: { x: 340, y: 850 }, to: { x: 560, y: 850 }, period: 600, travel: 200 }],
  });
  for (const level of [...LEVELS, rare]) {
    const r = new Round(level);
    const at = (p: { x: number; y: number }) => {
      const found = explain(r, p, 10);
      assert.ok(found?.name && found.about, `${level.name} ${p.x},${p.y}`);
      names.add(found.name);
      return found;
    };
    for (const g of level.goals) assert.equal(at(g).name, g.part ? PARTS[g.part].name : level.space ? "Lost pup" : "Sleeping pup");
    for (const p of r.pups.filter(({ id }) => id > 0)) assert.equal(at(p).name, "Helper pup");
    for (const s of r.surfaces) at(s);
    for (const p of [...(level.holes ?? []), ...(level.magnets ?? []), ...(level.wormholes ?? []).flat()]) at(p);
    // A quarter of the way along, because a comet's path can run over a platform in the middle
    for (const { from, to } of [...(level.beams ?? []), ...(level.comets ?? [])]) at({ x: from.x + (to.x - from.x) / 4, y: from.y + (to.y - from.y) / 4 });
  }
  for (const name of ["Platform", "Rock", "Heavy rock", "Springy wall", "Door", "Button", "Vine", "Rope", "Ice", "Goo", "Trampoline", "Crumbling platform", "Drifting platform", "Black hole", "Wormhole", "Magnet", "Tickle beam", "Comet", "Perch", "Scale", "Crowd plate", "Red button"]) assert.ok(names.has(name), name);
  assert.equal(explain(new Round(LEVELS[0]!), { x: 300, y: 300 }, 10), null);
});

test("lost pups in space are awake and walk over to link with a launched pup, but never to each other", () => {
  const ledge = { type: "platform" as const, x: 400, y: 510, width: 260, height: 20 };
  const far = { ...level, goals: [{ x: 500, y: 475 }, { x: 460, y: 475 }], surfaces: [level.surfaces[0]!, ledge] };
  const lone = { ...far, goals: [{ x: 500, y: 475 }] };
  const step = { type: "platform" as const, x: 260, y: 510, width: 30, height: 20, sticky: true };
  for (const space of [false, true]) {
    const r = new Round({ ...lone, space, surfaces: [step, ledge] });
    r.launch();
    const id = r.land(260, 480, 0);
    assert.deepEqual(r.neighbours(id), space ? [GOAL] : []);
    assert.equal(r.at(GOAL).x < 500, space);
    assert.equal(lone.goals[0]!.x, 500);
    assert.equal(r.status, "playing");
    // The original stays as it was when a copy goes on.
    const copy = r.clone();
    if (space) copy.drag(GOAL, { x: 500, y: 475 });
    assert.equal(r.at(GOAL).x < 500, space);
  }
  const r = new Round({ ...far, space: true, surfaces: [step, ledge] });
  r.advance(300);
  assert.equal(r.links.length, 0);
  assert.equal(r.at(GOAL).x, 500);
  assert.ok(r.canDrag(GOAL));
  const stuck = new Round({ ...lone, space: true, surfaces: [step, { ...ledge, sticky: true }] });
  stuck.launch();
  stuck.land(260, 480, 0);
  assert.equal(stuck.at(GOAL).x, 500);
  assert.equal(explain(r, { x: 500, y: 475 }, 5)!.name, "Lost pup");
});

test("only the levels of the space world are out in space", () => {
  WORLDS.forEach((w) => w.files.forEach((f) => assert.equal(LEVELS.find((l) => l.name === f.name)!.space === true, w.id === "space")));
});

test("pups run out of bounce on a wall instead of skipping along it", () => {
  const count = (over: Partial<LevelData>, x: number, vx: number) => {
    const stage = new Stage({ ...level, goals: [], ...over });
    const f = startFlight({ x, y: 300 }, { angle: 0, speed: vx });
    for (let bounces = 0; ;) {
      const e = stepFlight(f, stage);
      if (e?.type === "bounce" || e?.type === "edge") bounces++;
      if (e?.type === "miss") return { bounces, ticks: f.ticks };
    }
  };
  // Blown against the side of the screen, and against a tall wall.
  const wind = { gravity: { x: 0.5, y: 0.3 }, surfaces: [] };
  const side = count(wind, 500, 6);
  assert.ok(side.bounces >= 1 && side.bounces <= 3, `${side.bounces}`);
  const tall = count({ ...wind, surfaces: [{ type: "wall", x: 400, y: 600, width: 20, height: 1100 }] }, 300, 6);
  assert.ok(tall.bounces >= 1 && tall.bounces <= 3, `${tall.bounces}`);
  // Dropped on top of one it can't roll off.
  const flat = count({ surfaces: [{ type: "wall", x: 300, y: 700, width: 400, height: 20 }] }, 300, 0);
  assert.ok(flat.bounces >= 2 && flat.bounces <= 4, `${flat.bounces}`);
  assert.ok(flat.ticks < 300, `${flat.ticks}`);
});

test("the player can choose who goes next, and pups are counted by type", () => {
  const r = new Round({ ...level, helmets: 5, specials: [null, "rocket", "baby"] });
  const ids = () => r.queue.map((k) => typeOf(k, level).id);
  assert.deepEqual(typesAmong(r.queue, level).map(({ type }) => type.id), ["regular", "rocket", "baby"]);
  r.pick(2);
  assert.deepEqual(ids(), ["baby", "regular", "rocket", "regular", "rocket"]);
  assert.equal(r.launch().special, "baby");
  assert.equal(r.remaining, 4);
  // An item changes what a pup can do, not its type. Collars count where there are magnets.
  r.wear("rocket");
  assert.equal(ids()[0], "regular");
  assert.equal(typeOf({ color: 1 }, { magnets: [] }).id, "red");
});

test("the ship's crew is sorted into every type of pup", () => {
  const roles = crewRoles(22);
  assert.deepEqual(roles.map(({ kinds }) => kinds.length), [12, 2, 2, 2, 2, 2]);
  assert.deepEqual(crewRoles(42).map(({ kinds }) => kinds.length), [24, 2, 4, 4, 4, 4]);
  assert.equal(new Set(roles.map(({ name }) => name)).size, roles.length);
});

test("a reset deletes progress, and nothing else", () => {
  recordStars("First Steps", 3);
  addDust(7);
  meet(["long"]);
  save("muted", true);
  save("drafts", [1]);
  resetProgress();
  assert.deepEqual([bestStars("First Steps"), dust(), met("long")], [0, 0, false]);
  assert.deepEqual([load("muted", false), load<number[]>("drafts", [])], [true, [1]]);
});

test("power grows slowly at the start of a pull and faster towards the end", () => {
  const { MIN_PULL, PULL, MIN_SPEED, MAX_SPEED } = LAUNCH;
  assert.equal(speedOf(MIN_PULL), MIN_SPEED);
  assert.ok(Math.abs(speedOf(PULL) - MAX_SPEED) < 1e-9);
  assert.ok(speedOf((MIN_PULL + PULL) / 2) < MIN_SPEED + (MAX_SPEED - MIN_SPEED) * 0.35);
  for (let pull = MIN_PULL + 2; pull < PULL; pull++) {
    assert.ok(speedOf(pull + 1) - speedOf(pull) > speedOf(pull) - speedOf(pull - 1));
    assert.ok(Math.abs(pullFor(speedOf(pull)) - pull) < 1e-6);
  }
});

test("every animal in the dive is shown at a depth where it really lives", () => {
  const lives = (what: Animal, depth: number) => assert.ok(depth >= LIFE[what][0] && depth <= LIFE[what][1], `${what} at ${Math.round(depth)} m`);
  for (const { id, from, to } of BEATS) {
    for (const { what, depth } of SIGHTINGS[id] ?? []) {
      lives(what, depth);
      assert.ok(depth >= from && depth <= to, `${what} is not passed during ${id}`);
    }
    for (const what of AROUND[id] ?? []) [from, to].forEach((depth) => lives(what, depth));
  }
  for (const { what, y } of ON_CHART) lives(what, chartDepth(y));
});

test("the parts of the dive follow on from each other", () => {
  assert.equal(beatAt(0).id, "slice");
  assert.equal(beatAt(startOf("edge") + 0.01).id, "edge");
  assert.equal(beatAt(1e4).id, "chart");
  for (const [i, { from }] of BEATS.entries()) if (i && BEATS[i]!.id !== "chart") assert.ok(from >= BEATS[i - 1]!.to, "it only ever sinks");
});
