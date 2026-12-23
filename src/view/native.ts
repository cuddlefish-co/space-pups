import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { sound } from "./sound.ts";
import { PREFIX, alsoSave, load } from "./storage.ts";

/**
 * iOS may clear a web view's own storage when the phone runs low on space, so in the app
 * progress is kept in the app's settings too, and put back from there at the start.
 */
export async function keepProgress() {
  if (!Capacitor.isNativePlatform()) return;
  const { keys } = await Preferences.keys();
  for (const key of keys.filter((k) => k.startsWith(PREFIX))) {
    const { value } = await Preferences.get({ key });
    if (value !== null) localStorage.setItem(key, value);
  }
  // The sound setting was read before any of this was put back.
  if (load("muted", false) !== sound.muted) sound.toggle();
  alsoSave((key, value) => void (value === null ? Preferences.remove({ key }) : Preferences.set({ key, value })));
}
