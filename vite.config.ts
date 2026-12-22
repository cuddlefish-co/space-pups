import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { saveLevels } from "./tools/save-levels.ts";

export default defineConfig({
  base: "./",
  plugins: [saveLevels(fileURLToPath(new URL("levels", import.meta.url)))],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
});
