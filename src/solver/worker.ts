import { teach } from "./layers";
import Solver from "./Solver";
import CoordCube from "./CoordCube";

const solver = new Solver();
while (CoordCube.inited < CoordCube.INIT_STEPS) {
  const before = CoordCube.inited;
  solver.init();
  if (before === CoordCube.inited) throw new Error("未能初始化求解表");
}
self.onmessage = ({ data }: MessageEvent<string | { state: string }>) => {
  self.postMessage(typeof data === "string" ? solver.solve(data) : teach(data.state));
};
