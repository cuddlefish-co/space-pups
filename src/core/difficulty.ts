import scores from "../../levels/difficulty.json" with { type: "json" };
import type { LevelFile } from "./levelFile.ts";

/** What tools/difficulty.ts found out about a puzzle, and a fingerprint of how the level was then. */
export type Scores = Record<string, { score: number; of: string }>;

/** These can change without making a level any harder. */
const ASIDE = new Set(["name", "hint", "music", "par", "parcel", "find"]);

/** A short code for how a level plays. A level that is changed gets another one. */
export function fingerprint(level: LevelFile): string {
  // Sorted, as the builder may write the same level in another order
  const text = JSON.stringify(Object.fromEntries(Object.entries(level).filter(([key]) => !ASIDE.has(key))), (_, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  let n = 5381;
  for (let i = 0; i < text.length; i++) n = (n * 33 + text.charCodeAt(i)) >>> 0;
  return n.toString(36);
}

/** How hard a level is, for the list of levels. A question mark means that the level has changed since it was scored. */
export function difficultyOf(level: LevelFile): string {
  const known = (scores as Scores)[level.name];
  if (!level.puzzle || !known) return "Not scored";
  return `Difficulty ${known.score}${known.of === fingerprint(level) ? "" : "?"}`;
}
