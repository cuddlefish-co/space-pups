import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { type RequestListener, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ID, levelProblem, modernise, readLevel, slug, worldProblem, writeLevel } from "../src/core/levelFile.ts";
import { LEVELS, WORLDS } from "../src/core/levels.ts";
import { CATCH, jump, leapOf, lengthOf, placeOn, rests, waysHome } from "../src/core/home.ts";
import { ORIGIN, Round, dist } from "../src/core/Round.ts";
import { CLIMB, LIFE, ON_CLIMB, company, depthAlong, levelDepth, alongAt } from "../src/core/dive.ts";
import { FLIGHT, WORLD } from "../src/core/rules.ts";
import { typesAmong } from "../src/core/pupTypes.ts";
import { ITEMS } from "../src/core/shop.ts";
import { type Go, type Launch, follow, replay } from "../src/core/solve.ts";
import { lockedBy, typesBefore, watchZones, worlds } from "../src/view/library.ts";
import { save as keep } from "../src/view/storage.ts";
import { save, saveLevels } from "../tools/save-levels.ts";

const first = WORLDS[0]!.files[0]!;

test("every world and level file is sound, listed once and has its own name", () => {
  for (const { files: levels, ...world } of WORLDS) {
    assert.equal(worldProblem(world), null, world.id);
    // A world without levels has no folder yet.
    const files = existsSync(`levels/${world.id}`) ? readdirSync(`levels/${world.id}`) : [];
    assert.deepEqual(files.sort(), world.levels.map((l) => `${l}.json`).sort());
    levels.forEach((file, i) => assert.equal(levelProblem(file), null, world.levels[i]));
  }
  const ids = WORLDS.flatMap((w) => w.levels);
  assert.ok(ids.every((id) => ID.test(id)));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(LEVELS.map((l) => l.name.toLowerCase())).size, LEVELS.length);
});

test("a level written as text reads back the same", () => {
  for (const file of WORLDS.flatMap((w) => w.files)) assert.deepEqual(JSON.parse(writeLevel(file)), file);
});

test("a broken level says what is wrong instead of loading", () => {
  const broken: unknown[] = [null, 3, [], {}, { ...first, goals: [] }, { ...first, helmets: "many" }, { ...first, surfaces: [{ type: "cloud", x: 1, y: 1 }] }, { ...first, goals: [{ x: "1", y: null }] }];
  for (const file of broken) assert.equal(typeof levelProblem(file), "string", JSON.stringify(file)?.slice(0, 80));
});

test("a level saved before the bottom of the screen changed is moved to match, once", () => {
  const old = { ...first, goals: [{ x: 330, y: 527 }, { x: 100, y: 337 }], sleepers: [{ x: 300, y: 527 }], beams: [{ from: { x: 0, y: 100 }, to: { x: 9, y: 200 } }], surfaces: [
    { type: "platform" as const, x: 330, y: 570, width: 200, height: 20 }, { type: "asteroid" as const, x: 100, y: 410, radius: 40 }] };
  const now = modernise(old);
  assert.deepEqual(now.goals, [{ x: 330, y: 680 }, { x: 100, y: 490 }]);
  assert.deepEqual(now.sleepers, [{ x: 300, y: 680 }]);
  assert.deepEqual(now.surfaces.map((s) => s.y), [715, 555]);
  assert.deepEqual(now.beams, [{ from: { x: 0, y: 245 }, to: { x: 9, y: 345 } }]);
  assert.equal(modernise(now), now);
  for (const file of WORLDS.flatMap((w) => w.files)) assert.equal(modernise(file), file, file.name);
});

test("names become safe file names", () => {
  for (const name of ["../../etc/passwd", "Goo & Slime!", "  Été  "]) assert.ok(slug(name) === "" || ID.test(slug(name)), name);
});

test("the builder saves, reorders and moves level files, and refuses unsafe names", () => {
  const folder = mkdtempSync(join(tmpdir(), "levels-"));
  try {
    cpSync("levels", folder, { recursive: true });
    const order = () => JSON.parse(readFileSync(`${folder}/worlds.json`, "utf8")) as Array<{ id: string; levels: string[] }>;
    const file = { ...first, name: "Brand New" };
    const cave = { id: "cave", name: "Cave", look: "space" };
    save(folder, { world: cave, id: "brand-new", at: 0, file });
    assert.deepEqual(order().find((w) => w.id === "cave")!.levels, ["brand-new"]);
    assert.ok(readLevel(JSON.parse(readFileSync(`${folder}/cave/brand-new.json`, "utf8"))));
    save(folder, { world: { id: "ocean", name: "Full Fathom 5000", look: "ocean" }, id: "brand-new", at: 1, file });
    assert.equal(order().find((w) => w.id === "ocean")!.levels[1], "brand-new");
    assert.deepEqual(order().find((w) => w.id === "cave")!.levels, []);
    assert.ok(!existsSync(`${folder}/cave/brand-new.json`));
    for (const id of ["../evil", "a/b", "", "worlds.json"]) assert.throws(() => save(folder, { world: cave, id, at: 0, file }));
    assert.throws(() => save(folder, { world: { ...cave, id: "../up" }, id: "fine", at: 0, file }));
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("only the game's own page can write level files", async () => {
  let handler: RequestListener | null = null;
  const plugin = saveLevels("/nowhere") as unknown as { configureServer(server: unknown): void };
  plugin.configureServer({ middlewares: { use: (_: string, h: RequestListener) => (handler = h) } });
  const server = createServer(handler!).listen(0, "127.0.0.1");
  await new Promise((ok) => server.once("listening", ok));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const ask = async (headers: Record<string, string>, method = "POST") => (await fetch(at, { method, headers, body: method === "POST" ? "{}" : undefined })).status;
  const json = { "content-type": "application/json" };
  try {
    assert.equal(await ask(json), 403);
    assert.equal(await ask({ ...json, origin: "http://evil.example" }), 403);
    assert.equal(await ask({ "content-type": "text/plain", origin: at }), 403);
    assert.equal(await ask({ origin: at }, "GET"), 403);
    assert.equal(await ask({ ...json, origin: at }), 400);
  } finally {
    server.close();
  }
});

test("a world opens at half the stars of those before it, shows a little earlier, and is a secret until then", () => {
  const state = () => worlds().filter(({ entries }) => entries.length).map(({ id }) => {
    const lock = lockedBy(worlds(), id);
    return !lock ? "open" : lock.shown ? lock.more : "secret";
  });
  /** That many stars, from the first level on. */
  const win = (stars: number) => keep("stars", Object.fromEntries(LEVELS.map(({ name }, i) => [name, Math.max(0, Math.min(3, stars - i * 3))])));
  const total = (count: number) => worlds().filter(({ entries }) => entries.length).slice(0, count).reduce((sum, { entries }) => sum + entries.length * 3, 0);
  assert.deepEqual(worlds().map(({ id }) => id), ["space", "desert", "ocean", "retro", "jungle"]);
  assert.deepEqual(state(), ["open", "secret", "secret", "secret"]);
  const [two, three, four] = [1, 2, 3].map((n) => Math.ceil(total(n) / 2)) as [number, number, number];
  const near = (from: number, to: number) => from + Math.ceil((to - from) / 3);
  for (const [stars, expected] of [
    [near(0, two) - 1, ["open", "secret", "secret", "secret"]],
    [near(0, two), ["open", two - near(0, two), "secret", "secret"]],
    [two - 1, ["open", 1, "secret", "secret"]],
    [two, ["open", "open", "secret", "secret"]],
    [near(two, three), ["open", "open", three - near(two, three), "secret"]],
    [three, ["open", "open", "open", "secret"]],
    // Retro has no levels, so it is passed over
    [four - 1, ["open", "open", "open", 1]],
    [four, ["open", "open", "open", "open"]],
  ] as const) {
    win(stars);
    assert.deepEqual(state(), expected, `${stars} stars`);
  }
  // Each is news twice: when it shows and when it opens
  const news = (from: number, to: number) => {
    win(from);
    const since = watchZones();
    win(to);
    return since().map(({ world, number, more }) => [world.id, number, more]);
  };
  const seen = near(0, two);
  assert.deepEqual(news(seen - 1, seen), [["desert", 2, two - seen]]);
  assert.deepEqual(news(seen, two - 1), []);
  assert.deepEqual(news(two - 1, two), [["desert", 2, null]]);
  assert.deepEqual(news(four - 1, four), [["jungle", 4, null]]);
  // One that was already played stays open
  keep("stars", {});
  keep("tries", { "Right Button": 2 });
  assert.deepEqual(state(), ["open", "open", "secret", "secret"]);
  keep("tries", {});
});

test("every level has at least five specks of stardust, and the baby levels more", () => {
  for (const { name, dust, specials } of LEVELS) {
    if (specials?.includes("baby")) assert.ok(dust!.length > 5, name);
    else assert.ok(dust!.length >= 5, name);
  }
});

test("every level can be won perfectly: all the stardust and the item, with as few pups as three stars allow", () => {
  const ways = JSON.parse(readFileSync(new URL("../levels/perfect.json", import.meta.url), "utf8")) as Record<string, unknown[]>;
  for (const level of LEVELS) {
    assert.ok(ways[level.name], `${level.name} has no perfect way yet: run npm run perfect`);
    const r = level.puzzle
      ? follow(new Round(level), ways[level.name] as Array<Launch | Go>)
      : replay(level, (ways[level.name] as number[][]).map(([angle, speed, wait]) => ({ shot: { angle: angle!, speed: speed! }, wait: wait! })));
    assert.deepEqual([level.name, r.status, r.gathered, r.used, r.newBubbles], [level.name, "won", true, level.par, 0]);
    assert.equal(r.stars, 3);
  }
});

test("the first zone has 31 levels, the next two 32 and the jungle 16, none needs more than five pups, and each item is hidden in one of them", () => {
  WORLDS.filter(({ files }) => files.length).forEach(({ id, files }) => assert.deepEqual([id, files.length], [id, id === "space" ? 31 : id === "jungle" ? 16 : 32]));
  LEVELS.forEach(({ name, helmets }) => assert.ok(helmets <= 5, name));
  assert.deepEqual(LEVELS.flatMap(({ find }) => find ?? []).sort(), ITEMS.map(({ id }) => id).sort());
});

test("every level has a ladder down to the ground, and no long row of pups waiting to be linked", () => {
  for (const { name, ladder, sleepers } of LEVELS) {
    assert.ok(ladder && ladder.length >= 2 && ladder.length <= 8, name);
    assert.equal(ladder.at(-1)!.y, WORLD.GROUND_Y, name);
    assert.ok((sleepers ?? []).length <= 3, `${name} has a row of ${sleepers?.length} waiting pups`);
  }
});

test("on the way home nobody has to let go of the one in front before the ladder, and nobody climbs on top of another", () => {
  const ways = JSON.parse(readFileSync(new URL("../levels/perfect.json", import.meta.url), "utf8")) as Record<string, unknown[]>;
  for (const level of LEVELS) {
    const r = level.puzzle
      ? follow(new Round(level), ways[level.name] as Array<Launch | Go>)
      : replay(level, (ways[level.name] as number[][]).map(([angle, speed, wait]) => ({ shot: { angle: angle!, speed: speed! }, wait: wait! })));
    const home = waysHome(r);
    for (const goal of r.goalIds) assert.ok(home.some(({ id }) => id === goal), level.name);
    const ends = home.map((w) => w.wait + lengthOf(w.path)).sort((a, b) => a - b);
    ends.slice(1).forEach((end, i) => assert.ok(end - ends[i]! > 33, level.name));
    for (const w of home) {
      const front = home.find(({ id }) => id === w.after);
      if (!front) continue;
      // Past somebody who holds the ladder, it is as long as that one's own arm
      const arm = Math.max(dist(w.path[0]!, front.path[0]!), front.grips ? front.ladder : 0);
      if (front.grips) assert.ok(front.wait > w.wait, `${level.name}: the one holding the ladder left first`);
      for (let far = 0; far < w.wait + w.ladder; far += 5) {
        const now = dist(placeOn(w.path, far - w.wait), placeOn(front.path, far - front.wait));
        assert.ok(now < arm + 40, `${level.name}: an arm of ${Math.round(arm)} gets ${Math.round(now)} long`);
      }
    }
  }
});

test("whoever isn't linked to the ladder at the end jumps clear of what it stood on, and from high up there is room for those who catch it", () => {
  const ways = JSON.parse(readFileSync(new URL("../levels/perfect.json", import.meta.url), "utf8")) as Record<string, unknown[]>;
  let high = 0;
  for (const level of LEVELS) {
    const r = level.puzzle
      ? follow(new Round(level), ways[level.name] as Array<Launch | Go>)
      : replay(level, (ways[level.name] as number[][]).map(([angle, speed, wait]) => ({ shot: { angle: angle!, speed: speed! }, wait: wait! })));
    for (const { id, linked } of r.homeward()) {
      if (linked) continue;
      const { x, y } = r.at(id);
      const from = { x, y };
      const leap = leapOf(r, id, from);
      const on = r.surfaces[r.pup(id).surface]!;
      const [left, right] = level.sides ?? [0, WORLD.WIDTH];
      assert.equal(leap.high, WORLD.GROUND_Y - from.y > FLIGHT.SOFT_FALL, level.name);
      assert.ok(leap.x >= left + CATCH.WIDTH / 2 && leap.x <= right - CATCH.WIDTH / 2, `${level.name}: no room at ${leap.x}`);
      assert.ok(Math.abs(leap.x - on.x) > (on.width ?? 0) / 2, `${level.name}: it would fall through what it stands on`);
      const { at } = jump(leap.edge, { x: leap.x, y: WORLD.GROUND_Y }, leap.up);
      assert.deepEqual([at(0), Math.round(at(1).y)], [leap.edge, WORLD.GROUND_Y], level.name);
      if (leap.high) high++;
    }
  }
  assert.ok(high > 10);
});

test("a pup holds on to the ladder for the others only when there is air between that and its ledge", () => {
  const ledge = { type: "platform" as const, x: 200, y: 500, width: 60, height: 10 };
  assert.ok(rests([{ x: 239, y: 450 }, { x: 239, y: 1070 }], ledge));
  assert.ok(!rests([{ x: 255, y: 450 }, { x: 255, y: 1070 }], ledge));
  assert.ok(!rests([{ x: 200, y: 540 }, { x: 200, y: 1070 }], ledge));
});

test("nobody who needs rescuing could get to the ladder without help", () => {
  for (const level of LEVELS) {
    const r = new Round(level);
    for (const id of r.goalIds) {
      const [rung, at] = r.ends(ORIGIN, id);
      assert.ok(dist(rung, at) > r.reachOf(id), `${level.name}: someone to rescue is ${Math.round(dist(rung, at))} from the ladder`);
    }
  }
});

test("no level introduces more than one new type of pup, with the two colours of magnet as one", () => {
  const known = new Set(["regular"]);
  for (const level of LEVELS) {
    const fresh = typesAmong(new Round(level).queue, level).map(({ type: { id } }) => (id === "red" || id === "blue" ? "magnet" : id)).filter((id, i, all) => !known.has(id) && all.indexOf(id) === i);
    assert.ok(fresh.length <= 1, `${level.name}: ${fresh.join(", ")}`);
    for (const id of fresh) known.add(id);
  }
});

test("the levels of Full Fathom 5000 climb from the trench to the surface, past animals that live that deep", () => {
  const count = WORLDS.find(({ id }) => id === "ocean")!.levels.length;
  const depths = Array.from({ length: count }, (_, i) => levelDepth(i, count));
  assert.ok(Math.abs(depths[0]! - CLIMB.from) < 1 && Math.abs(depths.at(-1)! - CLIMB.to) < 1);
  depths.forEach((metres, i) => {
    if (i) assert.ok(metres < depths[i - 1]!, `level ${i + 1} is higher up than the one before`);
    assert.ok(Math.abs(depthAlong(alongAt(metres)) - metres) < 1);
    const { swim, stand } = company(metres, i);
    assert.ok(swim.length, `someone is around at ${metres} m`);
    for (const a of [...swim, ...(stand ? [stand] : [])]) assert.ok(LIFE[a][0] <= metres && metres <= LIFE[a][1], `${a} at ${metres} m`);
  });
  for (const { what, depth } of ON_CLIMB) assert.ok(LIFE[what][0] <= depth && depth <= LIFE[what][1], `${what} at ${depth} m`);
});

test("later zones don't introduce pups again, and nobody gets there without having met them", () => {
  const all = worlds();
  const typesOf = (id: string) => all.find((w) => w.id === id)!.entries.map(({ file }) => {
    const { queue, level } = new Round(readLevel(file));
    return typesAmong(queue, level).map(({ type }) => type.id);
  });
  assert.ok(!typesBefore(all, "space").has("baby"));
  for (const id of ["desert", "ocean", "jungle"]) assert.ok(typesBefore(all, id).has("baby"), id);
  // Levels open in order, and the next zone after two thirds of them
  const played = all.filter(({ entries }) => entries.length);
  played.forEach(({ id }, i) => {
    const later = new Set(played.slice(i + 1).flatMap((w) => typesOf(w.id)).flat());
    const levels = typesOf(id);
    const must = new Set(levels.slice(0, Math.ceil((levels.length * 2) / 3)).flat());
    for (const type of new Set(levels.flat())) {
      if (later.has(type) && !typesBefore(all, id).has(type)) assert.ok(must.has(type), `${type} can be missed in ${id}`);
    }
  });
});
