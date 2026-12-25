import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { type RequestListener, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ID, levelProblem, modernise, readLevel, slug, worldProblem, writeLevel } from "../src/core/levelFile.ts";
import { LEVELS, WORLDS } from "../src/core/levels.ts";
import { Round } from "../src/core/Round.ts";
import { WORLD } from "../src/core/rules.ts";
import { typesAmong } from "../src/core/pupTypes.ts";
import { ITEMS } from "../src/core/shop.ts";
import { type Go, type Launch, follow, replay } from "../src/core/solve.ts";
import { lockedBy, worlds } from "../src/view/library.ts";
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
    save(folder, { world: { id: "ocean", name: "Slimy Sea", look: "ocean" }, id: "brand-new", at: 1, file });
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

test("worlds open in order, and one that was already played stays open", () => {
  const shut = () => worlds().filter((w) => lockedBy(worlds(), w.id)).map(({ id }) => id);
  const win = (id: string, count: number) => worlds().find((w) => w.id === id)!.entries.slice(0, count).map(({ file }) => [file.name, 1]);
  assert.deepEqual(worlds().map(({ id }) => id), ["space", "desert", "ocean", "retro", "jungle"]);
  assert.deepEqual(shut(), ["desert", "ocean", "retro", "jungle"]);
  keep("stars", Object.fromEntries(win("space", 21)));
  assert.equal(lockedBy(worlds(), "desert")!.more, 1);
  keep("stars", Object.fromEntries(win("space", 22)));
  assert.deepEqual(shut(), ["ocean", "retro", "jungle"]);
  // Retro has no levels, so the jungle waits for the ocean.
  keep("stars", Object.fromEntries([...win("space", 22), ...win("desert", 11)]));
  assert.equal(lockedBy(worlds(), "jungle")!.world.id, "ocean");
  keep("stars", {});
  keep("tries", { "Right Button": 2 });
  assert.deepEqual(shut(), ["ocean", "retro", "jungle"]);
  keep("tries", {});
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

test("the first zone has 32 levels and the others 16, none needs more than five pups, and each item is hidden in one of them", () => {
  WORLDS.filter(({ files }) => files.length).forEach(({ id, files }) => assert.deepEqual([id, files.length], [id, id === "space" ? 32 : 16]));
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

test("no level introduces more than one new type of pup, with the two colours of magnet as one", () => {
  const known = new Set(["regular"]);
  for (const level of LEVELS) {
    const fresh = typesAmong(new Round(level).queue, level).map(({ type: { id } }) => (id === "red" || id === "blue" ? "magnet" : id)).filter((id, i, all) => !known.has(id) && all.indexOf(id) === i);
    assert.ok(fresh.length <= 1, `${level.name}: ${fresh.join(", ")}`);
    for (const id of fresh) known.add(id);
  }
});
