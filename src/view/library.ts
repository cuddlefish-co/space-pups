import { WORLDS } from "../core/levels.ts";
import { jobOf } from "../core/pupTypes.ts";
import type { PartId } from "../core/parts.ts";
import { type LevelFile, levelProblem, modernise } from "../core/levelFile.ts";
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
const fit = <T extends { file: LevelFile }>(saved: T): T => (levelProblem(saved.file) ? saved : { ...saved, file: modernise(saved.file) });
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

/** How much of a world has to be won, as a share of its levels, before the next one opens. */
const OPEN_AFTER = 2 / 3;

/**
 * What still has to be won before a world opens: null if it is open. Worlds open in order,
 * and one with no levels yet is passed over. A world someone has already played stays open.
 */
export function lockedBy(all: WorldEntries[], id: string): { world: WorldEntries; more: number } | null {
  if (devMode()) return null;
  const at = all.findIndex((w) => w.id === id);
  const before = all.slice(0, at).reverse().find((w) => w.entries.length);
  if (!before || all[at]!.entries.some(({ file }) => played(file.name))) return null;
  const won = before.entries.filter(({ file }) => bestStars(file.name) > 0).length;
  const more = Math.ceil(before.entries.length * OPEN_AFTER) - won;
  return more > 0 ? { world: before, more } : null;
}

/** The names of the worlds that can be played. */
export const openWorlds = (): string[] => {
  const all = worlds();
  return all.filter((w) => w.entries.length && !lockedBy(all, w.id)).map(({ name }) => name);
};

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
/** Stories that play the first time a world is opened, and where it is noted that they have been seen. */
export const OPENINGS: Record<string, { scene: string; seen: string }> = {
  [CRASH_WORLD]: { scene: "StoryScene", seen: "story" },
  [CREW_WORLD]: { scene: "ShipScene", seen: "shipStory" },
  [DIVE_WORLD]: { scene: "DiveScene", seen: "diveStory" },
};
/** Everyone from the big ship: each lost pup in its world is one of them, found once their level is won. */
export function shipCrew() {
  const home = (worlds().find(({ id }) => id === CREW_WORLD)?.entries ?? []).flatMap(({ file }) => file.goals.filter(({ part }) => !part).map((goal) => ({ job: jobOf(goal), is: bestStars(file.name) > 0 })));
  return { found: home.filter(({ is }) => is).length, all: home.length, /** How many with this job are back. */ back: (job: string) => home.filter((one) => one.is && one.job === job).length };
}
/** Pieces of the ship the player has brought back. */
export const foundParts = () => new Set(load<PartId[]>("parts", []));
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
