import CubieCube from "./CubieCube";
import Util from "./Util";

export type Lesson = { title: string; hint: string; action: string };
const names = Util.MOVE2STR.map((s) => s.trim());
const around = (s: string) =>
  ["FRBL", "RBLF", "BLFR", "LFRB"].map((ring) => s.replace(/[FRBL]/g, (c) => ring["FRBL".indexOf(c)]));
const top = ["U", "U'", "U2"];
const slots = [...top, ...around("R U R'"), ...around("R U' R'")];
const middle = [...top, ...around("U R U' R' U' F' U F"), ...around("U' L' U L U F U' F'")];
const solved = new CubieCube();
function multiply(a: CubieCube, b: CubieCube) {
  const c = new CubieCube();
  CubieCube.CornMult(a, b, c);
  CubieCube.EdgeMult(a, b, c);
  return c;
}
function algorithm(text: string) {
  return text.split(" ").reduce((a, t) => multiply(a, CubieCube.MoveCube[names.indexOf(t)]), solved);
}
// Project onto just the pieces being taught. Equivalent positions have identical
// transitions on these pieces, independent of the rest of the cube.
function pieces(first: number, last: number, edges: boolean) {
  return (cube: CubieCube) => {
    const values = edges ? cube.ea : cube.ca;
    let key = 0;
    for (let piece = first; piece <= last; piece++) {
      const pos = values.findIndex((v) => (edges ? v >> 1 : v & 7) === piece);
      key = key * 24 + pos * (edges ? 2 : 3) + (edges ? values[pos] & 1 : values[pos] >> 3);
    }
    return key;
  };
}
export function teach(state: string): Lesson[] {
  if (!CubieCube.MoveCube.length) CubieCube.InitMove();
  let cube = new CubieCube();
  if (!cube.deserialize(state) || cube.verify()) throw Error("无效局面");
  const lessons: Lesson[] = [];
  function stage(title: string, hint: string, choices: string[], project: (c: CubieCube) => string | number) {
    const target = project(solved);
    if (project(cube) === target) return;
    const moves = choices.map(algorithm);
    const queue = [{ cube, action: "" }];
    const seen = new Set([project(cube)]);
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      for (let j = 0; j < moves.length; j++) {
        const candidate = multiply(node.cube, moves[j]);
        const key = project(candidate);
        if (seen.has(key)) continue;
        const action = (node.action + " " + choices[j]).trim();
        if (key === target) {
          cube = candidate;
          lessons.push({ title, hint, action });
          return;
        }
        seen.add(key);
        queue.push({ cube: candidate, action });
      }
    }
    throw Error("未找到分层解法");
  }
  for (let n = 4; n < 8; n++)
    stage(
      "底层十字 · " + ["右", "前", "左", "后"][n - 4] + "棱",
      "让底色朝下，侧色对齐同色中心。",
      names,
      pieces(4, n, true),
    );
  for (let n = 4; n < 8; n++)
    stage(
      "底层角 · " + ["右前", "左前", "左后", "右后"][n - 4],
      "把目标角移到对应槽位，观察三个颜色是否匹配。",
      slots,
      pieces(4, n, false),
    );
  for (let n = 8; n < 12; n++)
    stage(
      "中层棱 · " + ["右前", "左前", "左后", "右后"][n - 8],
      "将不含顶色的棱插入两个中心之间。",
      middle,
      pieces(8, n, true),
    );
  stage("顶层十字", "观察顶棱朝向，先不管侧面顺序。", [...top, ...around("F R U R' U' F'")], (c) =>
    c.ea
      .slice(0, 4)
      .map((v) => v & 1)
      .join(""),
  );
  stage("顶面同色", "调整顶角朝向，保持十字。", [...top, ...around("R U R' U R U2 R'")], (c) =>
    c.ca
      .slice(0, 4)
      .map((v) => v >> 3)
      .join(""),
  );
  const swap = "R U R' U' R' F R2 U' R' U' R U R' F'";
  stage("顶角归位", "观察侧面角块，先让四个顶角归位。", [...top, ...around(swap)], pieces(0, 3, false));
  stage("顶棱归位", "轮换最后的棱块，检查六个面。", around("R U' R U R U R U' R' U' R2"), pieces(0, 3, true));
  if (cube.serialize() !== solved.serialize()) throw Error("分层校验失败");
  return lessons;
}
