import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Plugin } from "vite";
import { ID, type LevelFile, type WorldFile, levelProblem, worldProblem, writeLevel } from "../src/core/levelFile.ts";

const LIMIT = 200_000;

/** Lets the level builder write to `levels/` while the game runs on this computer. It isn't part of the finished game. */
export function saveLevels(folder: string): Plugin {
  return {
    name: "save-levels",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__levels", (req, res) => {
        const answer = (status: number, text: string) => {
          res.statusCode = status;
          res.setHeader("content-type", "text/plain");
          res.end(text);
        };
        // Only the game's own page may write files.
        if (req.method !== "POST" || req.headers.origin !== `http://${req.headers.host}` || req.headers["content-type"] !== "application/json") return answer(403, "Not allowed.");
        let body = "";
        req.on("data", (part: Buffer) => {
          body += part;
          if (body.length > LIMIT) req.destroy();
        });
        req.on("end", () => {
          try {
            save(folder, JSON.parse(body) as Request);
            answer(200, "Saved.");
          } catch (e) {
            answer(400, (e as Error).message);
          }
        });
      });
    },
  };
}

interface Request {
  world: Omit<WorldFile, "levels">;
  id: string;
  at: number;
  file: LevelFile;
}

export function save(folder: string, { world, id, at, file }: Request) {
  const problem = (typeof id !== "string" || !ID.test(id) || id.length > 60) ? "That file name can't be used." : levelProblem(file) ?? worldProblem({ ...world, levels: [] });
  if (problem) throw new Error(problem);
  const order = `${folder}/worlds.json`;
  const worlds = JSON.parse(readFileSync(order, "utf8")) as WorldFile[];
  if (!worlds.some((w) => w.id === world.id)) worlds.push({ ...world, levels: [] });
  mkdirSync(`${folder}/${world.id}`, { recursive: true });
  writeFileSync(`${folder}/${world.id}/${id}.json`, writeLevel(file));
  const moved: string[] = [];
  for (const w of worlds) {
    if (w.levels.includes(id) && w.id !== world.id) moved.push(w.id);
    w.levels = w.levels.filter((l) => l !== id);
    if (w.id !== world.id) continue;
    Object.assign(w, { name: world.name, look: world.look });
    w.levels.splice(Number.isInteger(at) ? Math.max(0, at) : w.levels.length, 0, id);
  }
  writeFileSync(order, `${JSON.stringify(worlds, null, 2)}\n`);
  // It is safely in its new world, so its old file can go.
  for (const from of moved) rmSync(`${folder}/${from}/${id}.json`);
}
