import { PARTS } from "./parts.ts";
import { GOAL, type Round } from "./Round.ts";
import { toSegment } from "./Stage.ts";
import { FLIGHT, PUP, TIMING, WORLD, hangs, sidesOf } from "./rules.ts";
import type { Surface, Vec } from "./types.ts";

/** What something in a level is, for a player who taps it. */
export interface Explained {
  name: string;
  about: string;
  /** Its middle. Things that drift keep this up to date themselves. */
  at: Vec;
  /** How big it is, to draw a line round it. Missing for long thin things. */
  size?: { w: number; h: number } | { r: number };
}

const seconds = Math.round(TIMING.CRUMBLE / 60);

/** Everything a platform can be, most telling first: its name then, and what to say about it. */
const PLATFORMS: Array<[is: (s: Surface) => unknown, name: string, about: string]> = [
  [(s) => s.bridge, "Star bridge", "The platform you put here yourself."],
  [(s) => s.bouncy, "Trampoline", "Throws pups back up into the air. Nobody can stay on it."],
  [(s) => s.button, "Button", "A pup sitting here holds the matching door open."],
  [(s) => s.sticky, "Goo", "Pups stick where they land. They can't walk or be dragged."],
  [(s) => s.ice, "Ice", "Slippery. Pups slide when they land, and can slide right off the end."],
  [(s) => s.crumble, "Crumbling platform", `Gives way ${seconds} seconds after a pup lands on it, then grows back.`],
  [(s) => s.move, "Drifting platform", ""],
];
const DRIFTS = "It moves, and links let go if they stretch too far.";

function surface(s: Surface, puzzle: boolean): { name: string; about: string } {
  const drifts = s.move ? [DRIFTS] : [];
  const say = (name: string, ...about: string[]) => ({ name, about: [...about, ...drifts].join(" ") });
  if (s.stuck?.line) return say("Rope", "You shot this here. Pups grab on to it, climb up and down it, and step off on to the ledge it is hooked on.");
  if (s.stuck) return say(hangs(s) ? "Goo rope" : "Goo ledge", hangs(s) ? "You shot this here. Pups grab on to it, climb up it and get on to what it hangs from." : "You shot this here. There is room for one pup on it, and it goes wherever the thing it stuck to goes.");
  if (s.pad?.by === "weight") return say("Crowd plate", `Moves everything marked in its colour while it carries ${s.pad.need ?? 1} pups. A heavy pup counts as two.`);
  if (s.pad) return say(s.pad.by === "heavy" ? "Scale" : `${s.pad.by === "blue" ? "Blue" : "Red"} button`, `Moves everything marked in its colour, for as long as a ${s.pad.by === "heavy" ? "heavy pup" : `pup with a ${s.pad.by} collar`} sits here.`);
  if (s.rail) return say(`${s.rail.color ? "Red" : "Blue"} magnet`, `Loose on its rail. Pups with a ${s.rail.color ? "red" : "blue"} collar pull it closer, and pups with the other colour push it away. Walls don't stop that.`);
  if (s.slides) return say(s.type === "wall" ? "Sliding wall" : "Sliding platform", "Slides along the dots when the scale, plate or button of its colour is worked. A sticky pup on it holds it still.");
  if (s.taken) return say("Perch", "Only big enough for the pup that is on it. Others tumble off.");
  if (s.type === "home") return say("Launcher", "Pull back and let go to launch a pup. A pup that drops back in here gets another go.");
  if (s.door) return say("Door", "Opens while a pup sits on its button. Pups bounce off it until then.");
  if (s.type === "wall") return say("Springy wall", s.bouncy ? "Every pup bounces off it, even a sticky one." : "Pups bounce off it.", puzzle ? "Nobody can reach through it, but arms fit through any opening and pups squeeze through narrow ones." : "Links can reach through it.");
  if (hangs(s)) {
    return say(s.type === "vine" ? "Vine" : "Rope", s.sticky
      ? "Pups grab on wherever they touch it. This one is sticky, so they can't climb."
      : "Pups grab on wherever they touch it, then climb up or down to link.");
  }
  if (s.type === "asteroid") {
    return say(s.pull ? "Heavy rock" : s.sticky ? "Sticky rock" : "Rock", s.pull ? "Its gravity bends the path of pups flying past." : "",
      s.sticky ? "Pups stick where they land." : "Pups can hold on anywhere, even underneath.");
  }
  const are = PLATFORMS.filter(([is]) => is(s));
  if (!are.length) return say("Platform", "Pups land on top and walk along it to link. They fly through it from below.");
  return say(are[0]![1], ...are.map(([, , about]) => about));
}

/** How far a point is from a box or a circle. 0 inside. */
const toBox = (p: Vec, at: Vec, w: number, h: number) => Math.hypot(Math.max(0, Math.abs(p.x - at.x) - w / 2), Math.max(0, Math.abs(p.y - at.y) - h / 2));
const toCircle = (p: Vec, at: Vec, r: number) => Math.max(0, Math.hypot(p.x - at.x, p.y - at.y) - r);

const toLine = (line: Vec[], p: Vec) => Math.min(...line.slice(1).map((b, i) => toSegment(p, line[i]!, b)));

/** What is at a point, or the closest thing within `slack` of it. Small things come first when two are as close. */
export function explain(round: Round, p: Vec, slack: number): Explained | null {
  const { stage, level } = round;
  let found: Explained | null = null;
  let nearest = slack;
  const offer = (d: number, thing: Explained) => {
    if (d < nearest) [found, nearest] = [thing, d];
  };
  const ball = (at: Vec, r: number, name: string, about: string) => offer(toCircle(p, at, r), { name, about, at, size: { r } });

  round.specks.forEach((at, i) => {
    if (!round.dust.has(i)) ball(at, 10, "Stardust", "Fly a pup through it to pick it up. It buys items in the shop.");
  });
  const home = level.ladder ? "ladder" : "lineup";
  const all = level.goals.length > 1;
  level.goals.forEach((goal, i) => {
    const { x, y } = round.at(GOAL - i);
    const at = { ...goal, x, y };
    if (at.part) ball(at, PUP.RADIUS + 10, PARTS[at.part].name, `${PARTS[at.part].about} Link pups all the way to the ${home} to collect it.${all ? " All the parts here have to be linked at once." : ""}`);
    else if (level.space) ball(at, PUP.RADIUS + 8, "Lost pup", `One of the ship's crew. It walks over to link when a pup lands near enough. Rescue it by linking pups all the way to the ${home}.${all ? " Everyone who is lost has to be linked at once." : ""}`);
    else ball(at, PUP.RADIUS + 8, "Sleeping pup", `Rescue it by linking pups all the way to the ${home}.${all ? " Everyone asleep with pink Zs has to be linked at once." : ""}`);
  });
  for (const at of round.pups) if (at.asleep) ball(at, PUP.RADIUS + 8, "Helper pup", level.space ? "One of the crew. It walks over to link when a pup lands near enough, and becomes part of the line." : "It wakes up when you link to it, and becomes part of the line.");
  for (const h of level.holes ?? []) ball(h, h.radius + 8, "Black hole", "Bends the path of pups nearby. Touch it and they get a dizzy ride down.");
  for (const at of (level.wormholes ?? []).flat()) ball(at, FLIGHT.WORMHOLE_RADIUS, "Wormhole", "Pups that fly in come out of the other one, just as fast.");
  for (const m of level.magnets ?? []) ball(m, 26, "Magnet", "Pulls in pups with a collar of its own colour and pushes the others away.");
  stage.surfaces.forEach((s) => {
    if (s.type === "asteroid") offer(toCircle(p, s, s.radius ?? 40), { ...surface(s, false), at: s, size: { r: s.radius ?? 40 } });
    else if (s.type === "home") {
      const at = { x: level.launcher.x, y: level.launcher.y + 20 };
      offer(toBox(p, at, 104, 82), { ...surface(s, false), at, size: { w: 104, h: 82 } });
    } else {
      const [w, h] = [hangs(s) ? 16 : s.width ?? 100, s.height ?? 20];
      offer(toBox(p, s, w, h), { ...surface(s, level.puzzle === true), at: s, size: { w, h } });
    }
  });
  level.beams?.forEach(({ from, to }) => offer(toSegment(p, from, to), {
    name: "Tickle beam", about: "Pups that link through it get the giggles and let go.", at: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
  }));
  level.comets?.forEach(({ from, to }, i) => {
    const comet = { name: "Comet", about: "Passes along this path now and then. Links it brushes let go, then join up again.", at: { ...p } };
    const at = stage.comet(i);
    offer(Math.min(toSegment(p, from, to), at ? toCircle(p, at, 14) : Infinity), comet);
  });
  if (level.ladder) offer(Math.max(0, toLine(level.ladder, p) - 9), { name: "Ladder", about: "The way home. A launched pup next to it can get to it, without holding on, and when everybody is linked they all climb down.", at: { ...p } });
  const [left, right] = sidesOf(level);
  // The cushions only count when the tap is on them, since platforms often reach the side.
  if (!found && p.y < WORLD.GROUND_Y && Math.min(p.x - left, right - p.x) < 14) {
    found = { name: "Springy side", about: "Pups bounce off both sides of the screen.", at: { ...p } };
  }
  return found;
}
