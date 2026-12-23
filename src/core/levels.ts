import type { LevelData } from "./types.ts";
import { type LevelFile, type WorldFile, inSpace, levelProblem, readLevel, worldProblem } from "./levelFile.ts";

/**
 * Levels are JSON files in `levels/`: one folder for each world, and `worlds.json`
 * for the order they come in. The level builder writes them. Run
 * `npm run check-levels` after changing any by hand.
 */
export interface World extends WorldFile {
  files: LevelFile[];
}

// Vite packs the files into the game. The tests and tools read them from disk.
const files: Record<string, unknown> = import.meta.env
  ? import.meta.glob("../../levels/**/*.json", { eager: true, import: "default" })
  : fromDisk();

function fromDisk(): Record<string, unknown> {
  const { process } = globalThis as unknown as { process: { getBuiltinModule(name: "node:fs"): {
    readdirSync(at: URL, how: { recursive: true }): string[];
    readFileSync(at: URL, how: "utf8"): string;
  } } };
  const fs = process.getBuiltinModule("node:fs");
  const folder = new URL("../../levels/", import.meta.url);
  const paths = fs.readdirSync(folder, { recursive: true }).filter((p) => p.endsWith(".json"));
  return Object.fromEntries(paths.map((p) => [`../../levels/${p.replaceAll("\\", "/")}`, JSON.parse(fs.readFileSync(new URL(p, folder), "utf8"))]));
}

function fail(what: string, problem: string | null) {
  if (problem) throw new Error(`levels/${what}: ${problem}`);
}

export const WORLDS: World[] = (files["../../levels/worlds.json"] as WorldFile[]).map((world) => {
  fail("worlds.json", worldProblem(world));
  return {
    ...world,
    files: world.levels.map((id) => {
      const file = files[`../../levels/${world.id}/${id}.json`];
      fail(`${world.id}/${id}.json`, file ? levelProblem(file) : "This file is missing.");
      return file as LevelFile;
    }),
  };
});

/** Every level in the game, in order. */
export const LEVELS: LevelData[] = WORLDS.flatMap((w) => w.files.map((file) => readLevel(file, inSpace(w.look))));
