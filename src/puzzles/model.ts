import { Quaternion, Vector3 as V } from "three";

export const names = { mirror: "镜面魔方", pyraminx: "金字塔", skewb: "斜转魔方", megaminx: "五魔方" };
export type Kind = keyof typeof names;
export function isKind(key: unknown): key is Kind {
  return typeof key === "string" && Object.hasOwnProperty.call(names, key);
}
export const kinds = Object.keys(names) as Kind[];
export const notation: Record<Kind, string> = {
  mirror: "U R F D L B，每次 90°。支持 M E S 中层、Rw 等宽转、x y z 整转和 R2 双转。",
  pyraminx:
    "U 顶、L 左、R 右、B 后，每次 120°。从尖角往底面数，u 只转尖角，2U 只转中层，3U 只转底层。U 仍转前两层，其他三个方向同理。",
  skewb: "以选定角为轴旋转 120°。R 右后下、L 左前下、U 左后上、B 左后下。小写表示对角端的另一半。",
  megaminx: "U 顶、D 底。上圈 F R BR BL L，下圈 FR DR B DL FL。单面 72°，R++ 和 D++ 为 144° 宽转，-- 反向。",
};
const eps = 1e-7;
type Face = { n: V; d: number; color: string };
export type Polygon = { points: V[]; normal: V; color: string };
export type Piece = { polys: Polygon[]; center: V; rotation: Quaternion };
export type Move = { name: string; axis: V; angle: number; min: number; max: number };
const avg = (a: V[]) => a.reduce((s, p) => s.add(p), new V()).divideScalar(a.length);
function unique(ps: V[]) {
  const list: V[] = [];
  for (const p of ps) if (!list.some((q) => q.distanceToSquared(p) < eps * eps)) list.push(p);
  return list;
}
function polygon(ps: V[], normal: V, color = ""): Polygon {
  const points = unique(ps),
    center = avg(points);
  const u = points[0].clone().sub(center),
    v = new V().crossVectors(normal, u);
  const angle = (p: V) => {
    const delta = p.clone().sub(center);
    return Math.atan2(delta.dot(v), delta.dot(u));
  };
  points.sort((a, b) => angle(a) - angle(b));
  return { points, normal, color };
}
// The outer solid is the intersection of the face half-spaces.
function solid(faces: Face[]) {
  const vertices: V[] = [];
  for (const [i, a] of faces.entries())
    for (let j = i + 1; j < faces.length; j++)
      for (let k = j + 1; k < faces.length; k++) {
        const b = faces[j],
          c = faces[k];
        const p = new V().crossVectors(b.n, c.n),
          det = p.dot(a.n);
        if (Math.abs(det) < eps) continue;
        p.multiplyScalar(a.d)
          .addScaledVector(new V().crossVectors(c.n, a.n), b.d)
          .addScaledVector(new V().crossVectors(a.n, b.n), c.d)
          .divideScalar(det);
        if (faces.every((f) => f.n.dot(p) <= f.d + eps)) vertices.push(p);
      }
  return faces.map((f) =>
    polygon(
      vertices.filter((p) => Math.abs(f.n.dot(p) - f.d) < eps),
      f.n,
      f.color,
    ),
  );
}
// Clip each convex piece, retaining dark internal caps exposed during turns.
function split(polys: Polygon[], axis: V, d: number): Polygon[][] {
  const side = (p: V) => axis.dot(p) - d;
  const values = polys.flatMap((f) => f.points.map(side));
  if (Math.min(...values) >= -eps || Math.max(...values) <= eps) return [polys];
  const low: Polygon[] = [],
    high: Polygon[] = [],
    cut: V[] = [];
  for (const f of polys) {
    const a: V[] = [],
      b: V[] = [];
    f.points.forEach((p, i) => {
      const q = f.points[(i + 1) % f.points.length],
        s = side(p),
        t = side(q);
      if (s <= eps) a.push(p);
      if (s >= -eps) b.push(p);
      if (Math.abs(s) <= eps) cut.push(p);
      if ((s > eps && t < -eps) || (t > eps && s < -eps)) {
        const v = p.clone().lerp(q, s / (s - t));
        a.push(v);
        b.push(v);
        cut.push(v);
      }
    });
    if (a.length >= 3) low.push({ ...f, points: a });
    if (b.length >= 3) high.push({ ...f, points: b });
  }
  low.push(polygon(cut, axis));
  high.push(polygon(cut, axis.clone().negate()));
  return [low, high];
}

function build(kind: Kind) {
  const faces: Face[] = [],
    moves: Move[] = [],
    cuts: { axis: V; d: number }[] = [];
  const face = (n: V, color: string, d = 1) => faces.push({ n, color, d });
  const cut = (axis: V, d: number) => cuts.push({ axis, d });
  const turn = (name: string, axis: V, min: number, order: number, max = Infinity, steps = 1) =>
    moves.push({ name, axis, min, max, angle: (-steps * 2 * Math.PI) / order });
  const up = new V(0, 1, 0),
    down = new V(0, -1, 0);
  const ring = (i: number, count: number, y: number) => {
    const a = (2 * Math.PI * i) / count,
      r = Math.sqrt(1 - y * y);
    return new V(Math.sin(a) * r, y, Math.cos(a) * r);
  };
  const cubeAxes = [up, new V(1, 0, 0), new V(0, 0, 1), down, new V(-1, 0, 0), new V(0, 0, -1)];
  if (kind === "mirror" || kind === "skewb") {
    cubeAxes.forEach((n, i) => {
      face(
        n,
        ["#fafafa", "#ee4437", "#13ae68", "#ffda35", "#ff9027", "#3278ed"][i],
        kind === "mirror" ? [0.55, 1.29, 1.14, 1.45, 0.71, 0.86][i] : 1,
      );
      if (i < 3) turn("yxz"[i], n, -Infinity, 4);
      if (kind !== "mirror") return;
      const name = "URFDLB"[i];
      cut(n, 1 / 3);
      turn(name, n, 1 / 3, 4);
      turn(name + "w", n, -1 / 3, 4);
      if ([2, 3, 4].includes(i)) turn("SEM"[i - 2], n, -1 / 3, 4, 1 / 3);
    });
    if (kind === "skewb") {
      [new V(1, -1, -1), new V(-1, -1, 1), new V(-1, 1, -1), new V(-1, -1, -1)].forEach((n, i) => {
        n.normalize();
        cut(n, 0);
        turn("RLUB"[i], n, 0, 3);
        turn("rlub"[i], n.clone().negate(), 0, 3);
      });
    }
  } else if (kind === "pyraminx") {
    [up, ring(-0.5, 3, -1 / 3), ring(0.5, 3, -1 / 3), ring(1.5, 3, -1 / 3)].forEach((n, i) => {
      face(n.clone().negate(), ["#ffd638", "#ea4134", "#276ee5", "#12b46a"][i], 1 / 3);
      const name = "ULRB"[i];
      cut(n, 1 / 9);
      cut(n, 5 / 9);
      turn(name, n, 1 / 9, 3);
      turn(name.toLowerCase(), n, 5 / 9, 3);
      // Single-layer gestures, distinct from the conventional two-layer turn.
      turn("2" + name, n, 1 / 9, 3, 5 / 9);
      turn("3" + name, n, -Infinity, 3, 1 / 9);
      // The visible right and left rotation axes pass through the B and L tips.
      if (name === "U") turn("y", n, -Infinity, 3);
      if (name === "B") turn("x", n, -Infinity, 3);
      if (name === "L") turn("z", n, -Infinity, 3);
    });
  } else {
    const upper = Array.from({ length: 5 }, (_, i) => ring(i, 5, 1 / Math.sqrt(5)));
    const axes = [up, ...upper, down, ...upper.map((n) => n.clone().negate())];
    axes.forEach((n, i) => {
      face(
        n,
        [
          "#f7fafc",
          "#11af68",
          "#e84236",
          "#3564e3",
          "#ffc927",
          "#9658d9",
          "#9ba5b1",
          "#b7e340",
          "#ff87b5",
          "#ffe99a",
          "#ef8425",
          "#30c9dc",
        ][i],
      );
      cut(n, 0.72);
      turn(["U", "F", "R", "BR", "BL", "L", "D", "B", "DL", "FL", "FR", "DR"][i], n, 0.72, 5);
    });
    turn("y", up, -Infinity, 5);
    turn("x", upper[1], -Infinity, 5);
    turn("z", upper[4], -Infinity, 5);
    // WCA wide turns leave the left or upper face fixed.
    turn("R++", upper[4].clone().negate(), -0.72, 5, Infinity, 2);
    turn("D++", down, -0.72, 5, Infinity, 2);
  }
  let parts = [solid(faces)];
  for (const { axis, d } of cuts) parts = parts.flatMap((p) => split(p, axis, d));
  const pieces = parts
    .filter((p) => p.some((f) => f.color))
    .map((polys) => ({ polys, center: avg(unique(polys.flatMap((f) => f.points))) }));
  return { pieces, moves };
}
const cache = new Map<Kind, ReturnType<typeof build>>();
export function geometry(kind: Kind) {
  if (!cache.has(kind)) cache.set(kind, build(kind));
  return cache.get(kind)!;
}
export function inverse(token: string) {
  if (token.endsWith("++")) return token[0] + "--";
  if (token.endsWith("--")) return token[0] + "++";
  return token.endsWith("'") ? token.slice(0, -1) : token + "'";
}
export function parse(kind: Kind, input: string) {
  const source = input.replace(/[’′]/g, "'").trim();
  const keys = geometry(kind)
    .moves.map((m) => m.name)
    .sort((a, b) => b.length - a.length);
  const list: string[] = [];
  for (let i = 0; i < source.length; ) {
    if (/\s/.test(source[i])) {
      i++;
      continue;
    }
    const key = keys.find((k) => source.startsWith(k, i) || (k.endsWith("++") && source.startsWith(k[0] + "--", i)));
    if (!key) throw Error("第 " + (i + 1) + " 个字符附近无法识别「" + source.slice(i, i + 5) + "」");
    let token = source.slice(i, i + key.length);
    i += key.length;
    if (!key.endsWith("++")) {
      if (source[i] === "2") token += source[i++];
      if (source[i] === "'") token += source[i++];
    }
    list.push(token);
  }
  return list;
}
export function resolve(kind: Kind, token: string): Move {
  const sign = token.endsWith("'") || token.endsWith("--") ? -1 : 1;
  const key = token.replace(/'$/, "").replace(/2$/, "").replace("--", "++");
  const base = geometry(kind).moves.find((m) => m.name === key);
  if (!base) throw Error("未知动作 " + token);
  return { ...base, angle: base.angle * sign * (/2'?$/.test(token) ? 2 : 1) };
}
export function includes(p: Piece, m: Move) {
  const depth = p.center.clone().applyQuaternion(p.rotation).dot(m.axis);
  return depth > m.min + eps && depth < m.max - eps;
}
export class Puzzle {
  pieces: Piece[];
  constructor(public kind: Kind) {
    this.pieces = geometry(kind).pieces.map((p) => ({ ...p, rotation: new Quaternion() }));
  }
  apply(token: string) {
    const m = resolve(this.kind, token),
      q = new Quaternion().setFromAxisAngle(m.axis, m.angle);
    for (const p of this.pieces) if (includes(p, m)) p.rotation.premultiply(q).normalize();
  }
  setup(tokens: string[]) {
    for (const p of this.pieces) p.rotation.identity();
    for (const t of tokens) this.apply(t);
  }
  get solved() {
    // Even silver stickers retain their original face identities. A whole
    // puzzle rotation is solved, but a misplaced or flipped piece isn't.
    const normals = new Map<string, V>();
    for (const p of this.pieces)
      for (const f of p.polys)
        if (f.color) {
          const n = f.normal.clone().applyQuaternion(p.rotation);
          const known = normals.get(f.color);
          if (known && known.dot(n) < 1 - eps) return false;
          normals.set(f.color, n);
        }
    return true;
  }
}
export function scramble(kind: Kind) {
  const flip = () => Math.random() < 0.5;
  if (kind === "megaminx")
    return Array.from({ length: 7 }, () =>
      [...Array.from({ length: 10 }, (_, i) => (i % 2 ? "D" : "R") + (flip() ? "++" : "--")), flip() ? "U" : "U'"].join(
        " ",
      ),
    ).join("\n");
  const options = kind === "mirror" ? "URFDLB" : kind === "pyraminx" ? "ULRB" : "RLUB";
  const list: string[] = [];
  while (list.length < (kind === "mirror" ? 24 : 11)) {
    const key = options[Math.floor(Math.random() * options.length)];
    if (list.length && list[list.length - 1][0] === key) continue;
    list.push(key + (kind === "mirror" && Math.random() < 0.33 ? "2" : flip() ? "'" : ""));
  }
  if (kind === "pyraminx") for (const k of "ulrb") if (Math.random() < 2 / 3) list.push(k + (flip() ? "'" : ""));
  return list.join(" ");
}

// Find a short return to the starting orientation without undoing layer turns.
// The three rotation generators span only 12, 24 or 60 distinct orientations.
export function homeTurns(kind: Kind, history: string[]) {
  const rotate = (q: Quaternion, token: string) => {
    const m = resolve(kind, token);
    return q.clone().premultiply(new Quaternion().setFromAxisAngle(m.axis, m.angle)).normalize();
  };
  const start = history.filter((t) => /^[xyz]/.test(t)).reduce(rotate, new Quaternion());
  const queue = [{ q: start, steps: [] as string[] }];
  for (const { q, steps } of queue) {
    if (Math.abs(q.w) > 1 - eps) return steps;
    for (const token of ["x", "x'", "y", "y'", "z", "z'"]) {
      const next = rotate(q, token);
      if (!queue.some((state) => Math.abs(state.q.dot(next)) > 1 - eps))
        queue.push({ q: next, steps: [...steps, token] });
    }
  }
  return [];
}
