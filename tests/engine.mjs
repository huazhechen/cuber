import assert from "node:assert/strict";
import { Vector3, Quaternion } from "three";
import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
globalThis.requestAnimationFrame = () => 0;
try {
  const { Puzzle, geometry, parse, resolve, includes, inverse, scramble, homeTurns } =
    await server.ssrLoadModule("/src/puzzles/model.ts");
  const { pickLayer, pickWholeTurn, pose: viewPose } = await server.ssrLoadModule("/src/puzzles/view.ts");
  for (const [kind, [parts, stickers, order]] of Object.entries({
    mirror: [26, 54, 4],
    pyraminx: [14, 36, 3],
    skewb: [14, 30, 3],
    megaminx: [62, 132, 5],
  })) {
    for (const onLeft of [true, false]) {
      const choice = pickWholeTurn(kind, onLeft);
      const axis = choice.move.axis.clone().applyQuaternion(viewPose(kind));
      const surface = new Vector3(onLeft ? -0.8 : 0.8, 0, 1);
      const motion = new Vector3().crossVectors(axis, surface).multiplyScalar(choice.direction);
      assert.ok(-motion.y > 0, `${kind} side drag must follow the finger downward`);
      for (const angle of [-7, -1.2, 0.8, 7]) {
        const step = Math.abs(choice.move.angle);
        const target = Math.round(angle / step) * step;
        const before = new Quaternion().setFromAxisAngle(choice.move.axis, angle);
        const after = new Quaternion()
          .setFromAxisAngle(choice.move.axis, angle - target)
          .multiply(new Quaternion().setFromAxisAngle(choice.move.axis, target));
        assert.ok(
          surface.clone().applyQuaternion(before).distanceTo(surface.clone().applyQuaternion(after)) < 1e-10,
          `${kind} release must preserve the last drag transform`,
        );
      }
    }
    const puzzle = new Puzzle(kind);
    const { moves } = geometry(kind);
    assert.equal(puzzle.pieces.length, parts);
    assert.equal(puzzle.pieces.flatMap((p) => p.polys.filter((f) => f.color)).length, stickers);
    assert.ok(puzzle.solved);
    const count = (m) => puzzle.pieces.filter((p) => includes(p, m)).length;
    const counts = moves.map(count);
    const pose = () =>
      puzzle.pieces
        .map((p) =>
          p.center
            .clone()
            .applyQuaternion(p.rotation)
            .toArray()
            .map((n) => Math.round(n * 1e5))
            .join(","),
        )
        .sort();
    const home = pose();
    const checkHome = () => {
      assert.ok(puzzle.solved);
      for (const p of puzzle.pieces) assert.ok(Math.abs(p.rotation.w) > 1 - 1e-7);
    };
    for (const m of moves) {
      const token = m.name;
      assert.equal(parse(kind, token)[0], token);
      assert.equal(resolve(kind, inverse(token)).angle, -m.angle);
      puzzle.apply(token);
      assert.equal(puzzle.solved, /^[xyz]$/.test(token), kind + " " + token);
      const period = kind === "skewb" && /^[xyz]/.test(token) ? 4 : order;
      assert.ok(Math.abs(m.angle + (2 * Math.PI) / period) < 1e-7 || token.endsWith("++"));
      for (let n = 1; n < period; n++) puzzle.apply(token);
      checkHome();
    }
    const rotations = parse(kind, "y x2 y' z x y2 z'");
    puzzle.setup([...rotations, ...homeTurns(kind, rotations)]);
    checkHome();
    const layers = moves.filter((m) => !/^[xyz]/.test(m.name)).map(count);
    if (kind === "pyraminx") {
      assert.deepEqual(layers, Array(4).fill([5, 1, 4, 9]).flat());
      for (const axis of "ULRB") {
        puzzle.setup(parse(kind, axis.toLowerCase() + " 2" + axis + " " + axis + "'"));
        checkHome();
        puzzle.setup(parse(kind, axis + " 3" + axis));
        assert.ok(puzzle.solved, "All three layers rotate the puzzle together");
        puzzle.setup(parse(kind, "R u L' 3B 2U r'"));
        for (const token of [axis.toLowerCase(), "2" + axis, "3" + axis]) {
          const m = resolve(kind, token);
          for (const piece of puzzle.pieces.filter((p) => includes(p, m))) {
            for (const f of piece.polys.filter((f) => f.color)) {
              const normal = f.normal.clone().applyQuaternion(piece.rotation);
              const tangent = m.axis.clone().cross(normal);
              if (tangent.lengthSq() < 1e-8) continue;
              const point = f.points[0].clone().applyQuaternion(piece.rotation);
              for (const sign of [-1, 1]) {
                const picked = pickLayer(kind, { piece, point, normal }, tangent.clone().multiplyScalar(sign));
                assert.equal(picked?.move.name, token);
              }
            }
          }
        }
      }
      puzzle.setup([]);
    }
    if (kind === "skewb") assert.ok(layers.every((n) => n === 7));
    if (kind === "megaminx") assert.deepEqual(layers, [...Array(12).fill(11), 51, 51]);
    if (kind === "mirror") {
      puzzle.apply("R");
      assert.notDeepEqual(pose(), home);
      puzzle.apply("R'");
      puzzle.setup(parse(kind, "R M' L'"));
      assert.ok(puzzle.solved);
      puzzle.setup([]);
    }
    assert.throws(() => parse(kind, "R ?"));
    for (let i = 0; i < 10; i++) {
      const seq = parse(kind, scramble(kind));
      for (const t of seq) puzzle.apply(t);
      assert.deepEqual(moves.map(count), counts);
      if (kind !== "mirror") assert.deepEqual(pose(), home);
      for (const t of seq.reverse()) puzzle.apply(inverse(t));
      checkHome();
    }
    console.log(kind, "geometry, turns and inverse scrambles passed");
  }
  const { default: Cube } = await server.ssrLoadModule("/src/cuber/cube.ts");
  const { TwistNode } = await server.ssrLoadModule("/src/cuber/twister.ts");
  const { stages } = await server.ssrLoadModule("/src/Cfop.tsx");
  const { average } = await server.ssrLoadModule("/src/Scores.tsx");
  const { default: Solver } = await server.ssrLoadModule("/src/solver/Solver.ts");
  const { default: Coord } = await server.ssrLoadModule("/src/solver/CoordCube.ts");
  const { fromFacelets, applyStickers } = await server.ssrLoadModule("/src/FaceNet.tsx");
  const { teach } = await server.ssrLoadModule("/src/solver/layers.ts");
  const { phase, analyze, daily } = await server.ssrLoadModule("/src/training.ts");
  const { SmartSession } = await server.ssrLoadModule("/src/smart-session.ts");
  const cube = new Cube(3);
  const initial = cube.serialize();
  const smart = new SmartSession();
  cube.twister.setup("R");
  smart.sync(cube.serialize());
  assert.equal(smart.move("R'", 123), initial);
  assert.equal(phase(initial, "U"), 4);
  assert.equal(phase(cube.serialize(), "U"), 0);
  assert.equal(analyze("R", "R'", "U")[0].steps, 1);
  assert.equal(daily("2026-01-01"), daily("2026-01-01"));
  assert.notEqual(daily("2026-01-01"), daily("2026-01-02"));
  const copy = new Cube(3);
  let count = 0;
  for (const stage of stages)
    for (const item of stage.cases) {
      cube.twister.setup("x2 (" + item.origin + ")'");
      if (stage.name === "F2L") {
        const state = cube.serialize();
        assert.equal(phase(state, "U"), 1, item.name);
        assert.equal(item.pattern.length, 27);
        for (const [index, color] of [...item.pattern].entries()) {
          if (color !== "?") assert.equal(color, state[index], item.name + " sticker " + index);
        }
      }
      const actions = new TwistNode(item.origin).parse();
      assert.ok(actions.length && !cube.complete, item.name);
      for (const a of actions) cube.twister.twist(a, true, true);
      assert.ok(cube.complete, item.name);
      count++;
    }
  assert.equal(count, 119);
  assert.equal(average([5000, 3000, 4000, 1000, 2000], 5), "3.00 s");
  assert.equal(average([Infinity, 4000, 3000, 2000, 1000], 5), "3.00 s");
  assert.equal(average([Infinity, Infinity, 1000, 2000, 3000], 5), "DNF");
  const solver = new Solver();
  for (let i = 0; i < 46 && Coord.inited < 46; i++) solver.init();
  assert.equal(Coord.inited, 46);
  for (let i = 1; i <= 40; i++) {
    cube.twister.setup(daily("2026-01-" + i));
    const lessons = teach(cube.serialize());
    for (const { action } of lessons)
      for (const move of new TwistNode(action).parse()) cube.twister.twist(move, true, true);
    assert.ok(cube.complete, "Layer lesson " + i);
  }
  for (const scramble of ["R", "R U F' L2 B2 D'", "F U2 L' R D F L U B D R2 U' F2"]) {
    cube.twister.setup(scramble);
    copy.reset();
    applyStickers({ cube: copy, order: 3 }, fromFacelets(cube.serialize()));
    assert.equal(copy.serialize(), cube.serialize());
    const lessons = teach(cube.serialize());
    for (const lesson of lessons)
      for (const move of new TwistNode(lesson.action).parse()) copy.twister.twist(move, true, true);
    assert.ok(copy.serialize() === initial);
    const solution = solver.solve(cube.serialize());
    assert.ok(!solution.startsWith("error"), solution);
    for (const a of new TwistNode(solution).parse()) cube.twister.twist(a, true, true);
    assert.ok(cube.complete, scramble);
  }
  console.log("119 cases, phase analysis, smart moves, averages, layer lessons and solver checks passed");
} finally {
  await server.close();
}
