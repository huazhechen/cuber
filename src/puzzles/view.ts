import * as T from "three";
import { geometry, includes, inverse, Kind, Move, Piece, Puzzle, resolve } from "./model";

export function pose(kind: Kind) {
  const angles = kind === "pyraminx" ? [0.13, -0.87] : kind === "megaminx" ? [0.53, -0.32] : [0.49, -0.62];
  return new T.Quaternion().setFromEuler(new T.Euler(angles[0], angles[1], 0));
}

// Compare the screen-space motion at the side being dragged, using a point
// on the front of the puzzle. This selects the axis with the strongest vertical motion.
export function pickWholeTurn(kind: Kind, onLeft: boolean) {
  const orientation = pose(kind);
  const point = new T.Vector3(onLeft ? -0.8 : 0.8, 0, 1);
  return [resolve(kind, "x"), resolve(kind, "z")]
    .map((move) => {
      const axis = move.axis.clone().applyQuaternion(orientation);
      const vertical = -new T.Vector3().crossVectors(axis, point).y;
      return { move, direction: Math.sign(vertical), score: Math.abs(vertical) };
    })
    .sort((a, b) => b.score - a.score)[0];
}

type Contact = { piece: Piece; point: T.Vector3; normal: T.Vector3 };

// All vectors here are in puzzle coordinates. The intersection of a slice
// and the touched face is parallel to axis × normal, even under perspective.
export function pickLayer(kind: Kind, { piece, point, normal }: Contact, swipe: T.Vector3) {
  let chosen: { move: Move; tangent: T.Vector3 } | undefined;
  let best = 0;
  const direction = swipe.clone().normalize();
  for (const m of geometry(kind).moves) {
    if (m.name.endsWith("++") || m.name.endsWith("w") || /^[xyz]$/.test(m.name)) continue;
    if (kind === "pyraminx" && /^[ULRB]$/.test(m.name)) continue;
    if (!includes(piece, m)) continue;
    const tangent = new T.Vector3().crossVectors(m.axis, normal);
    let weight = 1;
    if (tangent.lengthSq() < 1e-10) {
      // A Megaminx centre can only spin about its own face normal.
      if (kind !== "megaminx") continue;
      tangent.crossVectors(m.axis, point);
      weight = 0.45;
    }
    tangent.normalize();
    // Two Skewb axes may have the same projection on this face.
    if (kind === "skewb") weight += 0.0001 * m.axis.dot(normal);
    const score = weight * Math.abs(tangent.dot(direction));
    if (score > best) {
      best = score;
      chosen = { move: m, tangent };
    }
  }
  return chosen;
}

// Each piece has a solid dark shell and rounded inlaid stickers. One draw call per piece.
function meshData(piece: Piece, metal: string) {
  const vertices: number[] = [],
    colors: number[] = [];
  for (const { points, color, normal } of piece.polys) {
    function fan(loop: T.Vector3[], hex: string) {
      const base = new T.Color(hex);
      const center = loop.reduce((v, a) => v.add(a), new T.Vector3()).divideScalar(loop.length);
      for (let i = 0; i < loop.length; i++) {
        for (const v of [center, loop[i], loop[(i + 1) % loop.length]]) {
          vertices.push(v.x, v.y, v.z);
          const light = metal && color && hex === metal ? 1 + 0.21 * Math.sin(v.x * 4 + v.y * 3 + v.z) : 1;
          colors.push(base.r * light, base.g * light, base.b * light);
        }
      }
    }
    fan(points, "#171d26");
    if (!color) continue;
    const loop: T.Vector3[] = [];
    const inset = points.map((p, i) => {
      const before = points[(i + points.length - 1) % points.length],
        after = points[(i + 1) % points.length];
      const edge = before.clone().sub(p).normalize(),
        next = after.clone().sub(p).normalize();
      const bisector = edge.clone().add(next).normalize();
      const gap = metal ? 0.018 : 0.017;
      return p
        .clone()
        .addScaledVector(bisector, gap / Math.sqrt(1 - edge.dot(bisector) ** 2))
        .addScaledVector(normal, 0.002);
    });
    inset.forEach((p, i) => {
      const prev = inset[(i + inset.length - 1) % inset.length],
        next = inset[(i + 1) % inset.length];
      const r = Math.min(0.034, p.distanceTo(prev) * 0.18, p.distanceTo(next) * 0.18);
      const a = p.clone().lerp(prev, r / p.distanceTo(prev)),
        b = p.clone().lerp(next, r / p.distanceTo(next));
      for (let j = 0; j <= 3; j++) {
        const t = j / 3;
        loop.push(a.clone().lerp(p, t).lerp(p.clone().lerp(b, t), t));
      }
    });
    fan(loop, metal || color);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

type Drag = {
  id: number;
  down: T.Vector2;
  hit?: Contact;
  inverseRoot: T.Matrix4;
  move?: Move;
  dir?: T.Vector2;
  amount: number;
  since: number;
};
export function createView(
  canvas: HTMLCanvasElement,
  model: Puzzle,
  gold: boolean,
  commit: (token: string) => void,
  locked: boolean,
  sensitivity: number,
) {
  const { kind, pieces } = model;
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new T.Scene(),
    root = new T.Group(),
    camera = new T.PerspectiveCamera(30, 1, 0.1, 80);
  const metal = kind === "mirror" ? (gold ? "#ffca54" : "#d3def1") : "";
  const material = new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: metal ? 16 : 35,
    specular: metal ? 0x777777 : 0x111111,
  });
  const meshes = pieces.map((p, i) => {
    const m = new T.Mesh(meshData(p, metal), material);
    m.userData.index = i;
    root.add(m);
    return m;
  });
  scene.add(root, new T.AmbientLight(0xffffff, 1.65));
  const key = new T.DirectionalLight(0xffffff, 1.65);
  key.position.set(-3, 6, 4);
  scene.add(key);
  const base = pose(kind);
  // Replay inspection uses a separate rotation so its recorded moves stay read-only.
  const inspection = new T.Quaternion();
  root.quaternion.copy(base);
  let snapFrame = 0;
  const radiansPerPixel = (Math.PI / 64) * (sensitivity / 100) ** 2;
  const radius = { mirror: 2.37, skewb: 1.83, pyraminx: 1.13, megaminx: 1.43 }[kind];
  camera.position.z = radius * 5;
  let width = 0,
    height = 0,
    frame = 0,
    drag: Drag | undefined;
  // Keep the mirror's original visible centre fixed while its pieces turn.
  const center = new T.Box3();
  if (metal) {
    for (const piece of pieces)
      for (const face of piece.polys) if (face.color) for (const point of face.points) center.expandByPoint(point);
  }
  const mirrorCenter = metal ? center.getCenter(new T.Vector3()) : new T.Vector3();
  if (metal) root.position.copy(mirrorCenter).negate().applyQuaternion(base);
  const draw = () => {
    renderer.render(scene, camera);
  };
  function orient(axis?: T.Vector3, angle = 0) {
    root.quaternion.copy(base);
    if (axis) root.quaternion.multiply(new T.Quaternion().setFromAxisAngle(axis, angle));
    root.quaternion.multiply(inspection);
    draw();
  }
  function finishInspection() {
    cancelAnimationFrame(snapFrame);
    orient();
  }
  function settle(m: Move, from: number, target: number) {
    if (locked) inspection.premultiply(new T.Quaternion().setFromAxisAngle(m.axis, target)).normalize();
    const start = performance.now();
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 130;
    const step = (now: number) => {
      const t = duration ? T.MathUtils.clamp((now - start) / duration, 0, 1) : 1;
      orient(m.axis, (from - target) * (1 - t) ** 3);
      if (t < 1) snapFrame = requestAnimationFrame(step);
    };
    step(start);
  }
  function sync() {
    cancelAnimationFrame(frame);
    meshes.forEach((m, i) => m.quaternion.copy(pieces[i].rotation));
    draw();
  }
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setDrawingBufferSize(width, height, Math.min(2, window.devicePixelRatio || 1));
    camera.aspect = width / height;
    camera.fov = (2 * Math.atan(0.2 / Math.min(1, camera.aspect)) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  sync();
  function preview(m: Move, angle: number) {
    const q = new T.Quaternion().setFromAxisAngle(m.axis, angle);
    pieces.forEach((p, i) => {
      meshes[i].quaternion.copy(p.rotation);
      if (includes(p, m)) meshes[i].quaternion.premultiply(q);
    });
    draw();
  }
  function turn(token: string) {
    cancelAnimationFrame(frame);
    const m = resolve(kind, token);
    const from = !locked && drag?.move ? drag.amount : 0;
    if (!locked) drag = undefined;
    const selected = pieces.map((p) => includes(p, m));
    model.apply(token);
    const start = performance.now();
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180;
    const animate = (now: number) => {
      const t = duration ? Math.min(1, (now - start) / duration) : 1;
      const q = new T.Quaternion().setFromAxisAngle(m.axis, (from - m.angle) * (1 - t) ** 3);
      pieces.forEach((p, i) => {
        meshes[i].quaternion.copy(p.rotation);
        if (selected[i]) meshes[i].quaternion.premultiply(q);
      });
      draw();
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    animate(start);
  }
  const raycaster = new T.Raycaster();
  const rayAt = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    raycaster.setFromCamera(
      new T.Vector2((2 * (e.clientX - rect.left)) / width - 1, 1 - (2 * (e.clientY - rect.top)) / height),
      camera,
    );
    return raycaster.ray;
  };
  const down = (e: PointerEvent) => {
    if (drag || e.button !== 0 || !e.isPrimary) return;
    finishInspection();
    if (!locked) sync();
    rayAt(e);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (locked && hit) return;
    drag = {
      id: e.pointerId,
      down: new T.Vector2(e.clientX, e.clientY),
      inverseRoot: root.matrixWorld.clone().invert(),
      amount: 0,
      since: e.timeStamp,
    };
    if (hit?.face) {
      drag.hit = {
        piece: pieces[hit.object.userData.index],
        point: hit.point.clone().applyMatrix4(drag.inverseRoot),
        normal: hit.face.normal.clone().applyQuaternion(hit.object.quaternion).normalize(),
      };
    }
    canvas.setPointerCapture(e.pointerId);
  };
  const project = (v: T.Vector3) => {
    const p = v.clone().applyMatrix4(root.matrixWorld).project(camera);
    return new T.Vector2(p.x * width, -p.y * height);
  };
  const move = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    const delta = new T.Vector2(e.clientX, e.clientY).sub(drag.down);
    const scale = Math.min(width, height);
    if (!drag.hit) {
      if (!drag.move) {
        if (delta.length() < Math.max(4, scale / 128)) return;
        const horizontal = Math.abs(delta.x) > Math.abs(delta.y);
        const onLeft = drag.down.x < canvas.getBoundingClientRect().left + width / 2;
        if (horizontal) {
          drag.move = resolve(kind, "y");
          drag.dir = new T.Vector2(1, 0);
        } else {
          const choice = pickWholeTurn(kind, onLeft);
          drag.move = choice.move;
          drag.dir = new T.Vector2(0, choice.direction);
        }
      }
      drag.amount = delta.dot(drag.dir!) * radiansPerPixel;
      if (locked) orient(drag.move.axis, drag.amount);
      else preview(drag.move, drag.amount);
      return;
    }
    if (!drag.move) {
      if (delta.length() < 6) return;
      const { point, normal } = drag.hit;
      const face = new T.Plane().setFromNormalAndCoplanarPoint(normal, point);
      const end = rayAt(e).clone().applyMatrix4(drag.inverseRoot).intersectPlane(face, new T.Vector3());
      if (!end) return;
      const choice = pickLayer(kind, drag.hit, end.sub(point));
      if (!choice) return;
      drag.move = choice.move;
      drag.dir = project(point.clone().addScaledVector(choice.tangent, 0.01)).sub(project(point)).normalize();
    }
    if (drag.move && drag.dir) {
      const fraction = T.MathUtils.clamp(delta.dot(drag.dir) / (scale * 0.31), -1, 1);
      drag.amount = fraction * Math.abs(drag.move.angle);
      preview(drag.move, drag.amount);
    }
  };
  const end = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (e.type === "pointerup") move(e);
    if (!drag.hit) {
      const { move: m, amount, since } = drag;
      if (!m) {
        drag = undefined;
        return;
      }
      const step = Math.abs(m.angle);
      let count = Math.round(Math.abs(amount) / step) * Math.sign(amount);
      const speed = (Math.abs(amount) * 1000) / Math.max(1, e.timeStamp - since);
      if (!count && Math.abs(amount) > 0.16 && speed > 0.2) count = Math.sign(amount);
      if (e.type !== "pointerup") {
        drag = undefined;
        finishInspection();
        sync();
        return;
      }
      const target = count * step;
      const order = Math.round((2 * Math.PI) / step);
      let multiple = count % order;
      if (Math.abs(multiple) > order / 2) multiple -= order * Math.sign(multiple);
      if (!locked && multiple) {
        // Bake the turn into every piece, then ease only the remaining fraction.
        const token = m.name + (Math.abs(multiple) === 2 ? "2" : "") + (multiple > 0 ? "'" : "");
        drag.amount = amount - target + multiple * step;
        commit(token);
      }
      if (locked) settle(m, amount, target);
      else if (!multiple) {
        // Ease cancelled or full-circle drags back through the same piece transforms.
        const start = performance.now();
        const stepBack = (now: number) => {
          const t = T.MathUtils.clamp((now - start) / 130, 0, 1);
          preview(m, (amount - target) * (1 - t) ** 3);
          if (t < 1) frame = requestAnimationFrame(stepBack);
        };
        stepBack(start);
      }
      drag = undefined;
      return;
    }
    if (e.type === "pointerup" && drag.move && Math.abs(drag.amount / drag.move.angle) > 0.12) {
      commit(drag.amount < 0 ? drag.move.name : inverse(drag.move.name));
    } else sync();
    drag = undefined;
  };
  // Keep the browser from treating a fast turn as a page fling and suppressing the next toolbar tap.
  const preventFling = (e: TouchEvent) => {
    if (e.cancelable) e.preventDefault();
  };
  canvas.addEventListener("touchstart", preventFling, { passive: false });
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("lostpointercapture", end);
  return {
    turn,
    sync,
    resetView() {
      inspection.identity();
      finishInspection();
      sync();
    },
    dispose() {
      cancelAnimationFrame(snapFrame);
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("touchstart", preventFling);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
      canvas.removeEventListener("lostpointercapture", end);
      meshes.forEach((m) => m.geometry.dispose());
      material.dispose();
      renderer.dispose();
    },
  };
}
