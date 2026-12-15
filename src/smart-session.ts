import Cube from "./cuber/cube";
import { TwistAction } from "./cuber/twister";
import { fromFacelets, applyStickers } from "./FaceNet";
export class SmartSession {
  cube = new Cube(3);
  initial = "";
  moves: string[] = [];
  start = 0;
  sync(state: string) {
    if (!/^[URFDLB]{54}$/.test(state)) throw Error();
    this.cube.reset();
    this.cube.history.clear();
    applyStickers({ cube: this.cube, order: 3 }, fromFacelets(state));
    this.initial = state;
    this.moves = [];
    this.start = 0;
  }
  move(move: string, now: number) {
    if (!this.initial || !/^([URFDLB])['2]?$/.test(move)) return;
    if (!this.moves.length) this.start = now;
    this.moves.push(move);
    this.cube.twister.twist(new TwistAction(move), true, true);
    return this.cube.serialize();
  }
}
