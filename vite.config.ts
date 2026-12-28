import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { saveLevels } from "./tools/save-levels.ts";

// The version number is kept in one place, the Xcode project
const version = readFileSync(new URL("ios/App/App.xcodeproj/project.pbxproj", import.meta.url), "utf8").match(/MARKETING_VERSION = ([\d.]+);/)?.[1];
if (!version) throw new Error("No MARKETING_VERSION in the Xcode project");

export default defineConfig({
  base: "./",
  define: { "import.meta.env.VERSION": JSON.stringify(version) },
  plugins: [saveLevels(fileURLToPath(new URL("levels", import.meta.url)))],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
});
