// What can be picked up on the way through a puzzle: the states of explore.ts, together with the stardust taken so far.
import type { Arc, Node, Step } from "./explore.ts";

interface Edge { to: number; label: number; step: Step }

/** The states of a puzzle as numbers, to go through them quickly for one choice of stardust after another. */
export interface Dusty {
  /** The shortest way to solve it with all these specks, or null. A label left out is a step that can't be done more often than so many times. */
  shortest(specks: number, without?: { label: string; times: number }): Step[] | null;
}

/** The arcs that differ in which of these specks they take, the ones with the most shots first. */
export function merge(arcs: Arc[], specks: number): Arc[] {
  const all = new Map<number, Arc & { best: number }>();
  for (const arc of arcs) {
    const takes = arc.takes & specks;
    const was = all.get(takes);
    if (!was) all.set(takes, { ...arc, takes, best: arc.shots });
    else {
      was.shots += arc.shots;
      if (arc.shots > was.best) Object.assign(was, { shot: arc.shot, best: arc.shots });
    }
  }
  return [...all.values()].sort((a, b) => b.shots - a.shots);
}

export function dusty(nodes: Map<string, Node>): Dusty {
  const index = new Map([...nodes.keys()].map((key, i) => [key, i]));
  const labels = new Map<string, number>();
  const edges: Edge[][] = [...nodes.values()].map(({ key, steps }) => steps.filter(({ to, arcs }) => to !== key || arcs.some((a) => a.takes)).map((step) => {
    if (!labels.has(step.label)) labels.set(step.label, labels.size);
    return { to: index.get(step.to)!, label: labels.get(step.label)!, step };
  }).sort((a, b) => b.step.shots - a.step.shots));
  const won = index.get("won");

  let last = { specks: -1, merged: new Map<Arc[], Arc[]>() };
  return {
    shortest(specks, without) {
      if (won === undefined) return null;
      if (last.specks !== specks) last = { specks, merged: new Map() };
      const { merged } = last;
      // Only the bits in use, so that each state has a small number
      const used = Array.from({ length: 31 }, (_, i) => i).filter((i) => specks & (1 << i));
      const squeeze = (takes: number) => used.reduce((sum, bit, i) => (takes & (1 << bit) ? sum | (1 << i) : sum), 0);
      const all = (1 << used.length) - 1;
      const times = without?.times ?? 1;
      const barred = without ? labels.get(without.label) : -1;
      const width = (all + 1) * times;
      const from = new Map<number, { at: number; step: Step; arc: Arc }>();
      const seen = new Uint8Array(edges.length * width);
      const start = index.get("start")! * width;
      seen[start] = 1;
      let now = [start];
      const small = new Map<number, number>();
      while (now.length) {
        const next: number[] = [];
        for (const at of now) {
          const node = Math.floor(at / width);
          const rest = at % width;
          const count = Math.floor(rest / (all + 1));
          const had = rest % (all + 1);
          for (const { to, label, step } of edges[node]!) {
            const n = label === barred ? count + 1 : count;
            if (n >= times && label === barred) continue;
            let arcs = merged.get(step.arcs);
            if (!arcs) merged.set(step.arcs, (arcs = merge(step.arcs, specks)));
            for (const arc of arcs) {
              let takes = small.get(arc.takes);
              if (takes === undefined) small.set(arc.takes, (takes = squeeze(arc.takes)));
              const has = had | takes;
              if (to === won && has !== all) continue;
              const key = to * width + n * (all + 1) + has;
              if (seen[key]) continue;
              seen[key] = 1;
              from.set(key, { at, step, arc });
              if (to === won) {
                const path: Step[] = [];
                for (let k = key; k !== start; k = from.get(k)!.at) {
                  const { step: s, arc: a } = from.get(k)!;
                  path.unshift({ ...s, shots: a.shots, arcs: [a] });
                }
                return path;
              }
              next.push(key);
            }
          }
        }
        now = next;
      }
      return null;
    },
  };
}

/** How many steps of a way could be left out or done differently and still pick up everything. With 0, it is the only one: every way there is has all of its steps. */
export function sole(g: Dusty, specks: number, path: Step[]): number {
  const labels = [...new Set(path.map((s) => s.label))];
  return labels.filter((label) => g.shortest(specks, { label, times: path.filter((s) => s.label === label).length })).length;
}
