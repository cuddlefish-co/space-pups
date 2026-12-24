import { load, save } from "./storage.ts";
import type { TrackName } from "./music.ts";

/** True with `npm run dev`, on the website (`npm run build:site`) and in what `npm run build:test` makes, and never in `npm run build`, which is for the App Store. */
// The tests run without Vite, where there is no `env`.
export const TESTING = import.meta.env ? import.meta.env.DEV || import.meta.env.MODE === "site" || import.meta.env.MODE === "testing" : false;
/** True where the level builder and the gallery are: with `npm run dev` and on the website. */
export const TOOLS = import.meta.env ? import.meta.env.DEV || import.meta.env.MODE === "site" : false;

/** Whether every act, level and ending can be played without winning the ones before. On in a test version until it is switched off in the settings. */
export const anyLevel = () => TESTING && load("anyLevel", true);
export const setAnyLevel = (on: boolean) => save("anyLevel", on);

/** Songs to listen to in the settings: the one in use, and others to choose between, also for a part that is to come before it. */
export const BAJA_SONGS: ReadonlyArray<readonly [TrackName, string]> = [
  ["desertCalabaceado", "Calabaceado"], ["desertNorteno", "Norteño"], ["desertNocturne", "Nocturne"], ["desertProcession", "Procession"],
];
