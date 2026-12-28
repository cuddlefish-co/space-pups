import { WORLDS } from "../core/levels.ts";
import { pupsFor } from "../core/Round.ts";
import { jobOf, typesAmong } from "../core/pupTypes.ts";
import { type PartId, nowPart } from "../core/parts.ts";
import { type LevelFile, inSpace, levelProblem, modernise, readLevel } from "../core/levelFile.ts";
import { ITEMS } from "../core/shop.ts";
import { bestStars, load, played, save } from "./storage.ts";
import { devMode } from "./testing.ts";

/** A level as the menu and the builder see it. */
export interface Entry {
  /** The name of its file, without `.json`. */
  id: string;
  world: string;
  file: LevelFile;
  /** Saved in this browser by the level builder, new or in place of the one in the game. */
  draft: boolean;
  /** Where it comes in its world, counting from 0. */
  at: number;
}

export interface WorldInfo {
  id: string;
  name: string;
  look: string;
}

export interface WorldEntries extends WorldInfo {
  entries: Entry[];
}

type Draft = Omit<Entry, "draft">;
/** One saved before the bottom of the screen changed is moved to match. Broken ones are left for the check to drop. */
const fit = <T extends { file: LevelFile }>(saved: T): T => {
  const goals = saved.file?.goals?.map?.((goal) => (goal.part ? { ...goal, part: nowPart(goal.part) } : goal));
  const file = goals ? { ...saved.file, goals } : saved.file;
  // It may hide an item that has since been taken out of the game
  if (file?.find && !ITEMS.some(({ id }) => id === file.find)) delete file.find;
  return levelProblem(file) ? saved : { ...saved, file: modernise(file) };
};
const drafts = () => load<Draft[]>("drafts", []).map(fit);
const ownWorlds = () => load<WorldInfo[]>("worlds", []);

/** The worlds in the game with everything saved in this browser put in. */
export function worlds(): WorldEntries[] {
  const own = ownWorlds();
  const all: WorldEntries[] = WORLDS.map(({ id, name, look, levels, files }) => ({
    id, name, look, ...own.find((w) => w.id === id),
    entries: levels.map((level, at) => ({ id: level, world: id, file: files[at]!, draft: false, at })),
  }));
  for (const w of own) if (!all.some(({ id }) => id === w.id)) all.push({ ...w, entries: [] });
  for (const d of [...drafts()].sort((a, b) => a.at - b.at)) {
    const world = all.find(({ id }) => id === d.world);
    if (!world || levelProblem(d.file)) continue;
    world.entries = world.entries.filter(({ id }) => id !== d.id);
    world.entries.splice(d.at, 0, { ...d, draft: true });
  }
  for (const w of all) w.entries.forEach((e, at) => (e.at = at));
  return all;
}

/** How many of the stars in the worlds before it open a world, as a share of all there are. */
const OPEN_AFTER = 1 / 2;
/** How far the player has to be from one world opening to the next one opening, as a share of the way, before that next one shows at all. */
const SHOW_AFTER = 1 / 3;

/**
 * What still has to be won before a world opens: null if it is open. Worlds open in order,
 * and one with no levels yet is passed over. A world someone has already played stays open.
 * Only the next one to open can be `shown`, once its stars are near enough. Those after it are a secret.
 */
export const lockedBy = (all: WorldEntries[], id: string): Lock | null => (devMode() ? null : lockOf(all, id));

type Lock = { more: number; shown: boolean };
/** The same, whether or not dev mode opens everything. */
function lockOf(all: WorldEntries[], id: string): Lock | null {
  const at = all.findIndex((w) => w.id === id);
  const before = all.slice(0, at).filter((w) => w.entries.length);
  const last = before.at(-1);
  if (!last || all[at]!.entries.some(({ file }) => played(file.name))) return null;
  const opensAt = (worlds: WorldEntries[]) => Math.ceil(worlds.reduce((sum, w) => sum + w.entries.length * 3, 0) * OPEN_AFTER);
  const stars = before.flatMap((w) => w.entries).reduce((sum, { file }) => sum + bestStars(file.name), 0);
  const [from, to] = [opensAt(before.slice(0, -1)), opensAt(before)];
  if (stars >= to && !lockOf(all, last.id)) return null;
  return { more: Math.max(1, to - stars), shown: stars >= from + Math.ceil((to - from) * SHOW_AFTER) && !lockOf(all, last.id) };
}

/** Types of pup that the worlds before this one already have, so nobody needs to be introduced to them again. */
export function typesBefore(all: WorldEntries[], id: string): Set<string> {
  const before = all.slice(0, all.findIndex((w) => w.id === id));
  return new Set(["regular", ...before.flatMap(({ entries, look }) => entries.flatMap(({ file }) => {
    const level = readLevel(file, inSpace(look));
    return typesAmong(pupsFor(level), level).map(({ type }) => type.id);
  }))]);
}

/** Something to announce about a world: it shows for the first time, with this many stars still to win, or it opens. */
export interface ZoneNews {
  world: WorldInfo;
  /** Which zone it is, counting from 1. */
  number: number;
  /** Null once it is open. */
  more: number | null;
}

/** Remembers which worlds show and are open. Call what it returns later on for what is new since then. In dev mode too, where they all show anyway. */
export function watchZones(): () => ZoneNews[] {
  const now = () => {
    const all = worlds().filter((w) => w.entries.length);
    return all.map((world, i) => ({ world, number: i + 1, lock: lockOf(all, world.id) }));
  };
  const stage = (lock: Lock | null) => (!lock ? 2 : lock.shown ? 1 : 0);
  const before = new Map(now().map(({ world, lock }) => [world.id, stage(lock)]));
  return () => now().filter(({ world, lock }) => stage(lock) > (before.get(world.id) ?? 0)).map(({ world, number, lock }) => ({ world, number, more: lock?.more ?? null }));
}

export const entries = (): Entry[] => worlds().flatMap((w) => w.entries);

export const saveDraft = (draft: Draft) => save("drafts", [...drafts().filter((d) => d.id !== draft.id || d.world !== draft.world), draft]);
export const dropDraft = (id: string, world: string) => save("drafts", drafts().filter((d) => d.id !== id || d.world !== world));
export const saveWorld = (world: WorldInfo) => save("worlds", [...ownWorlds().filter(({ id }) => id !== world.id), world]);
export const dropWorld = (gone: string) => save("worlds", ownWorlds().filter(({ id }) => id !== gone));

/** What is on the builder's table, kept so a reload never loses it. */
export interface Bench {
  file: LevelFile;
  world: string;
  /** Missing until it is saved for the first time. */
  id?: string;
  at?: number;
  /** Something to say once the page is back. */
  note?: string;
  /** The builder was open, so go back to it. */
  open?: boolean;
}
export const bench = (): Bench | null => {
  const saved = load<Bench | null>("bench", null);
  return saved && fit(saved);
};
export const saveBench = (b: Bench) => save("bench", b);

/** The world where the saucer came down. */
export const CRASH_WORLD = "desert";
/** The world where the big ship was wrecked, and its crew is scattered. */
export const CREW_WORLD = "space";
/** The world where the saucer sank, and its crew has to get back up. */
export const DIVE_WORLD = "ocean";
/** The world where the saucer sank into the ground while nobody was looking. */
export const SINK_WORLD = "jungle";
/** Stories that play the first time a world is opened, and where it is noted that they have been seen. */
export const OPENINGS: Record<string, { scene: string; seen: string }> = {
  [CRASH_WORLD]: { scene: "StoryScene", seen: "story" },
  [CREW_WORLD]: { scene: "ShipScene", seen: "shipStory" },
  [DIVE_WORLD]: { scene: "DiveScene", seen: "diveStory" },
  [SINK_WORLD]: { scene: "JungleScene", seen: "jungleStory" },
};
/** Everyone from the big ship: each lost pup in its world is one of them, found once their level is won. */
export function shipCrew() {
  const home = (worlds().find(({ id }) => id === CREW_WORLD)?.entries ?? []).flatMap(({ file }) => file.goals.filter(({ part }) => !part).map((goal) => ({ job: jobOf(goal), is: bestStars(file.name) > 0 })));
  return { found: home.filter(({ is }) => is).length, all: home.length, /** How many with this job are back. */ back: (job: string) => home.filter((one) => one.is && one.job === job).length };
}
/** Pieces of the ship the player has brought back. */
export const foundParts = () => new Set(load<string[]>("parts", []).map(nowPart));
/** Every piece there is to find, most of them more than once, found once their level is won. */
export function shipParts() {
  const out = (worlds().find(({ id }) => id === CRASH_WORLD)?.entries ?? []).flatMap(({ file }) => file.goals.flatMap(({ part }) => (part ? [{ part, is: bestStars(file.name) > 0 }] : [])));
  const count = (list: typeof out) => ({ found: list.filter(({ is }) => is).length, all: list.length });
  return { ...count(out), of: (id: PartId) => count(out.filter(({ part }) => part === id)) };
}
/** Remember some pieces, so that they show on the ship. */
export function keepParts(ids: PartId[]) {
  save("parts", [...new Set([...foundParts(), ...ids])]);
}
