import Cube from "./cuber/cube";
import { TwistNode } from "./cuber/twister";
import { faces } from "./FaceNet";

export type Goal = "Cross" | "F2L" | "每日挑战";
export const phaseLabels = ["Cross", "F2L", "OLL", "PLL"];
const order = "URFDLB";
const opposite = "DLBURF";

// Match piece stickers against the current centres, including whole-cube rotations.
export function phase(state: string, base: string) {
  const centers = order.split("").map((_, i) => state[i * 9 + 4]);
  const side = order[centers.indexOf(base)];
  const up = opposite[order.indexOf(side)];
  const indices = (f: string) => faces.find(([face]) => face === f)![2];
  const bottom = indices(side);
  const top = new Set<number>(indices(up));
  const wrong = new Set<number>();
  for (const [face, , ids] of faces) {
    const i = order.indexOf(face);
    ids.forEach((id, j) => {
      if (state[i * 9 + j] !== centers[i]) wrong.add(id);
    });
  }
  if ([1, 3, 5, 7].some((i) => wrong.has(bottom[i]))) return 0;
  for (const id of wrong) if (!top.has(id)) return 1;
  const start = order.indexOf(up) * 9;
  if (new Set(state.slice(start, start + 9)).size > 1) return 2;
  return wrong.size ? 3 : 4;
}
export function analyze(scene: string, action: string, base: string, ticks?: number[], ms?: number) {
  const cube = new Cube(3);
  cube.twister.setup(scene);
  const steps = new TwistNode(action).parse();
  const cuts = [0, 0, 0, 0];
  function check(index: number) {
    const done = phase(cube.serialize(), base);
    for (let i = done; i < 4; i++) cuts[i] = index + 1;
  }
  check(0);
  steps.forEach((move, i) => {
    cube.twister.twist(move, true, true);
    check(i + 1);
  });
  const stamp = (i: number) => (i === 0 ? 0 : i === steps.length ? ms : ticks?.[i - 1]);
  return cuts.map((n, i) => {
    const prev = cuts[i - 1] || 0;
    const a = stamp(prev),
      b = stamp(n);
    return {
      stage: phaseLabels[i],
      from: prev,
      to: n,
      steps: steps.slice(prev, n).filter((s) => !/^[xyz]$/.test(s.sign)).length,
      ms: a !== undefined && b !== undefined ? Math.max(0, b - a) : undefined,
      complete: n <= steps.length,
    };
  });
}

export function today() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
export function daily(day = today()) {
  let seed = Number(day.replace(/-/g, ""));
  const next = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed * n) / 4294967296);
  };
  let axis = -1;
  return Array.from({ length: 25 }, () => {
    const choices = [0, 1, 2].filter((n) => n !== axis);
    axis = choices[next(choices.length)];
    return "UDRLFB"[2 * axis + next(2)] + ["", "'", "2"][next(3)];
  }).join(" ");
}
