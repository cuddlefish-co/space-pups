import { WORLDS } from "../core/levels.ts";
import { PART_IDS, type PartId } from "../core/parts.ts";
import { type LevelFile, levelProblem, modernise } from "../core/levelFile.ts";
import { load, save } from "./storage.ts";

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

/** The world where the ship came down. Its story plays before the first level there. */
export const CRASH_WORLD = "desert";
/** Pieces of the ship the player has brought back. */
export const foundParts = () => new Set(load<PartId[]>("parts", []));
/** Keep some pieces. Says whether that was the last of them. */
export function keepParts(ids: PartId[]): boolean {
  const had = foundParts();
  const all = new Set([...had, ...ids]);
  save("parts", [...all]);
  return had.size < PART_IDS.length && all.size >= PART_IDS.length;
}
