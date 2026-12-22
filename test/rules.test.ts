import test from "node:test";
import assert from "node:assert/strict";
import { PARTS } from "../src/core/parts.ts";
import { explain } from "../src/core/explain.ts";
import { GOAL, ORIGIN, Round, dist } from "../src/core/Round.ts";
import { pointAt, pullBack, startFlight, stepFlight } from "../src/core/flight.ts";
import { LAUNCH, PUP, REACH, WORLD } from "../src/core/rules.ts";
import { LEVELS } from "../src/core/levels.ts";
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
  land(r, 100);
  assert.deepEqual(r.neighbours(ORIGIN), [1]);
  assert.ok(r.at(1).x > 150);
  land(r, 520);
  assert.deepEqual(r.neighbours(GOAL), [2]);
  assert.ok(r.at(2).x < 480);
});

test("the winning line is made of neighbours in reach of each other", () => {
  const r = new Round(level);
  while (r.status === "playing") land(r, 100 + r.used * 130);
  assert.equal(r.status, "won");
  assert.equal(r.stars, 3);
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
  land(r, 100);
  r.drag(1, { x: 60, y: 300 });
  r.drop();
  assert.equal(r.at(1).x, 60);
  r.release(1);
  assert.ok(r.at(1).x > 150);
});

test("dragging can win after the last pup is used", () => {
  const r = new Round({ ...level, helmets: 1, goals: [{ x: 300, y: 467 }] });
  r.pups.push({ id: 1, surface: 0, x: 20, y: 467, placed: true, kind: { color: 0 } });
  r.queue = [];
  assert.ok(r.out);
  r.drag(1, { x: 150, y: 467 });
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
  const down = (n: number, room: number) => pullBack(-Math.PI / 2, { x: 0, y: n }, room).pull;
  assert.equal(down(65, 65), LAUNCH.PULL);
  assert.ok(down(40, 65) < LAUNCH.PULL);
  assert.equal(down(10, 65), 10);
  // Whatever the aim was before, the pup goes the opposite way to the pull.
  for (const before of [-0.3, aim, -Math.PI / 2, -2.8]) {
    assert.ok(Math.abs(pullBack(before, { x: 0, y: 40 }).angle + Math.PI / 2) < 1e-9);
    assert.ok(Math.abs(pullBack(before, { x: 60, y: 60 }).angle + (3 * Math.PI) / 4) < 1e-9);
  }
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
    const strays = lv.sleepers?.length ?? 0;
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
        if (e.type === "miss") r.miss();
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
  const r = new Round({ ...level, goals: [{ x: 5000, y: 0 }], surfaces: [{ ...floor, x: 100, width: 40, move: { x: 300, y: 0, period: 400 } }] });
  land(r, 100);
  assert.equal(r.links.length, 1);
  r.advance(100);
  assert.ok(Math.abs(r.pups[0]!.x - 400) < 9);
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
  const beam = { from: { x: 80, y: 0 }, to: { x: 80, y: 700 } };
  const still = { ...floor, sticky: true };
  const always = new Round({ ...level, surfaces: [still], beams: [beam] });
  land(always, 140);
  assert.equal(always.links.length, 0);
  const blinking = new Round({ ...level, surfaces: [still], beams: [{ ...beam, blink: [50, 50] }] });
  land(blinking, 140);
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

test("special pups: long arms reach further, splitters are two, sticky ones cling to walls", () => {
  const far = { ...level, surfaces: [{ ...floor, sticky: true }] };
  const long = new Round(far);
  long.land(220, 480, 0, { color: 0, special: "long" });
  assert.equal(long.links.length, 1);
  const plain = new Round(far);
  plain.land(220, 480, 0);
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
  assert.equal(gap(140, baby), 0);
  assert.equal(gap(140, { color: 0 }), 1);
  assert.equal(gap(100, baby), 1);
  // Long arms can't make up for a baby's.
  const r = new Round({ ...level, surfaces: [{ ...floor, sticky: true }] });
  r.land(240, 480, 0, { color: 0, special: "long" });
  r.land(400, 480, 0, baby);
  assert.equal(r.neighbours(2).length, 0);
});

test("pups grab vines and ropes in passing, climb to link, and never leave the ends", () => {
  for (const type of ["vine", "rope"] as const) {
    const hanging = { type, x: 180, y: 380, width: 10, height: 300 };
    const { e, f } = flight({ surfaces: [hanging] });
    assert.equal(e.type, "land");
    assert.ok(Math.abs(f.x - hanging.x) <= PUP.RADIUS);

    const far = { ...level, goals: [{ x: 180, y: -400 }], origin: { x: 60, y: 560 } };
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
  const r = new Round({ ...level, sleepers: [{ x: 100, y: 400, surface: 0 }, { x: 240, y: 400, surface: 0 }] });
  assert.equal(r.links.length, 0);
  assert.ok(r.pups.every((p) => p.asleep));
  land(r, 60);
  assert.ok(r.pups.every((p) => !p.asleep));
});

test("a new bubble costs a star but never a pup", () => {
  const r = new Round({ ...level, goals: [{ x: 200, y: 467 }], bubble: 100 });
  r.launch();
  r.advance(250);
  assert.equal(r.newBubbles, 2);
  r.land(100, 480, 0);
  assert.equal(r.status, "won");
  assert.equal(r.stars, 1);
});

test("items: pick-me-up, bridge, freeze, big hug, mega and goo boots do what they say", () => {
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

  // A hug joins pups that are too far apart, and lets go when it ends.
  land(r, 200);
  land(r, 400);
  assert.equal(r.links.length, 0);
  r.bigHug();
  assert.ok(r.links.length > 0);
  for (let i = 0; i < 500; i++) r.tick();
  assert.equal(r.links.length, 0);

  // Mega links from twice as far.
  const m = new Round(far);
  m.wear("mega");
  const kind = m.launch();
  m.land(300, 480, 0, kind);
  assert.equal(m.links.length, 1 + Number(dist(m.at(1), m.at(GOAL)) <= 320));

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

test("every level has five specks of stardust that a launch can reach", () => {
  for (const l of LEVELS) {
    const r = new Round(l);
    assert.equal(r.specks.length, 5, l.name);
    const left = new Set(r.specks);
    for (let deg = -168; deg <= -12 && left.size; deg += 2) for (let speed = 5; speed <= 22 && left.size; speed += 0.5) {
      const stage = new Stage(l);
      const f = startFlight(l.launcher, { angle: (deg * Math.PI) / 180, speed });
      for (;;) {
        stage.tick();
        const e = stepFlight(f, stage);
        for (const s of left) if (dist(s, f) < 30) left.delete(s);
        if (e?.type === "land" || e?.type === "miss") break;
      }
    }
    assert.equal(left.size, 0, l.name);
  }
});

test("every sleeping pup has to be linked, and they never link to each other", () => {
  const goals = [{ x: 240, y: 467 }, { x: 390, y: 467 }];
  const r = new Round({ ...level, goals });
  assert.equal(r.links.length, 0);
  assert.ok(dist(goals[0]!, goals[1]!) < REACH);
  r.launch();
  r.land(120, 480, 0);
  assert.ok(!r.links.some(([a, b]) => a <= GOAL && b <= GOAL));
  assert.equal(r.status, "playing");
  while (r.status === "playing" && !r.out) land(r, 300);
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

test("steerable helmets nudge a pup, less than a parasail does", () => {
  const drift = (over: Partial<LevelData>, boost?: "glide") => {
    const stage = new Stage({ ...level, surfaces: [], ...over });
    const at = (steer: number) => {
      const f = startFlight({ x: 300, y: 200 }, { angle: -Math.PI / 2, speed: 3 }, { color: 0, boost });
      f.steer = steer;
      for (let i = 0; i < 35; i++) stepFlight(f, stage);
      return f.x;
    };
    return at(1) - at(0);
  };
  assert.equal(drift({}), 0);
  assert.ok(drift({ steerable: true }) > 10);
  assert.ok(drift({ steerable: true }) < drift({}, "glide") * 0.7);
});

test("everything in every level can be tapped to find out what it is", () => {
  const names = new Set<string>();
  for (const level of LEVELS) {
    const r = new Round(level);
    const at = (p: { x: number; y: number }) => {
      const found = explain(r, p, 10);
      assert.ok(found?.name && found.about, `${level.name} ${p.x},${p.y}`);
      names.add(found.name);
      return found;
    };
    for (const g of level.goals) assert.equal(at(g).name, g.part ? PARTS[g.part].name : "Sleeping pup");
    for (const p of r.pups) assert.equal(at(p).name, "Helper pup");
    for (const s of r.surfaces) at(s);
    for (const p of [...(level.holes ?? []), ...(level.magnets ?? []), ...(level.wormholes ?? []).flat()]) at(p);
    for (const { from, to } of [...(level.beams ?? []), ...(level.comets ?? [])]) at({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  }
  for (const name of ["Platform", "Rock", "Heavy rock", "Springy wall", "Door", "Button", "Vine", "Rope", "Ice", "Goo", "Trampoline", "Crumbling platform", "Drifting platform", "Black hole", "Wormhole", "Magnet", "Tickle beam", "Comet"]) assert.ok(names.has(name), name);
  assert.equal(explain(new Round(LEVELS[0]!), { x: 300, y: 300 }, 10), null);
});
