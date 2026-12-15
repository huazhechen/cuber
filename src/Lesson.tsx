import { useLayoutEffect } from "react";
import * as THREE from "three";
import type World from "./cuber/world";
import { FACE } from "./cuber/define";
import { faces } from "./FaceNet";

export type Cue = {
  from: number;
  to: number;
  text: string;
  face?: keyof typeof FACE;
  cell?: number;
  style?: "arrow" | "piece" | "sticker" | "hide" | "fade";
};
export function cueAt(list: Cue[], step: number) {
  return list.find((c) => c.from <= step && step <= c.to);
}
function target(world: World, cue: Cue) {
  if (!cue.face || world.order !== 3) return;
  const index = faces.find(([face]) => face === cue.face)?.[2][cue.cell ?? 0];
  if (index === undefined) return;
  const piece = world.cube.initials[index];
  return { piece, sticker: piece.stickers[FACE[cue.face]] };
}

export function useMark(world: World, cue?: Cue) {
  const cube = world.cube;
  useLayoutEffect(() => {
    const mark = cue && target(world, cue);
    if (!mark || !cue.style || cue.style === "arrow") return;
    const meshes =
      cue.style === "sticker" ? [mark.sticker] : [mark.piece.frame, ...mark.piece.stickers.filter(Boolean)];
    const restore = meshes.map((mesh) => {
      const original = mesh.material as THREE.Material;
      const visible = mesh.visible;
      const material = original.clone();
      if (cue.style === "hide") mesh.visible = false;
      else if (cue.style === "fade") {
        material.transparent = true;
        material.opacity = 0.22;
        material.depthWrite = false;
      } else if (material instanceof THREE.MeshLambertMaterial) {
        material.color.set("#ff4687");
        material.emissive.set("#ff4687");
        material.emissiveIntensity = 0.8;
      }
      mesh.material = material;
      return () => {
        mesh.visible = visible;
        mesh.material = original;
        material.dispose();
      };
    });
    cube.dirty = true;
    return () => {
      restore.forEach((f) => f());
      cube.dirty = true;
    };
  }, [world, cube, cue]);
}

export function annotate(ctx: CanvasRenderingContext2D, world: World, cue?: Cue) {
  if (!cue) return;
  const { width: w, height: h } = ctx.canvas;
  const size = Math.min(w, h);
  ctx.save();
  const mark = target(world, cue);
  if (mark && cue.style === "arrow") {
    const p = mark.sticker.getWorldPosition(new THREE.Vector3()).project(world.camera);
    const x = ((1 + p.x) * w) / 2,
      y = ((1 - p.y) * h) / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(y - h / 2, x - w / 2));
    ctx.scale(size / 400, size / 400);
    ctx.fillStyle = "#ff3366";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "white";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-20, -12);
    ctx.lineTo(-20, -4);
    ctx.lineTo(-58, -4);
    ctx.lineTo(-58, 4);
    ctx.lineTo(-20, 4);
    ctx.lineTo(-20, 12);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
  if (cue.text) {
    const lines = cue.text.split("\n").slice(0, 3);
    const font = size * 0.042;
    const high = font * (lines.length * 1.35 + 0.55);
    ctx.font = "bold " + font + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(13,23,43,.90)";
    ctx.fillRect((w - size * 0.94) / 2, h - high - size * 0.02, size * 0.94, high);
    ctx.fillStyle = "white";
    lines.forEach((line, i) =>
      ctx.fillText(line, w / 2, h - high - size * 0.02 + font * (0.95 + i * 1.35), size * 0.89),
    );
  }
  ctx.restore();
}

export function CueEditor({
  list,
  change,
  total,
  order,
  step,
}: {
  list: Cue[];
  change: (items: Cue[]) => void;
  total: number;
  order: number;
  step: number;
}) {
  const update = (index: number, patch: Partial<Cue>) =>
    change(list.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  return (
    <section className="cues">
      <p>第 0 步是初始画面。区间含首尾，重叠时优先显示靠前的标注。每条最多三行。</p>
      {list.map((cue, i) => (
        <article key={i}>
          <div className="helper-tools">
            {(["from", "to"] as const).map((key) => (
              <label key={key}>
                {key === "from" ? "从" : "至"}
                <input
                  type="number"
                  min={0}
                  max={total}
                  value={cue[key]}
                  onChange={(e) => {
                    const n = Math.max(0, Math.min(total, Math.floor(Number(e.target.value))));
                    update(
                      i,
                      key === "from" ? { from: n, to: Math.max(n, cue.to) } : { to: n, from: Math.min(n, cue.from) },
                    );
                  }}
                />
              </label>
            ))}
            <button onClick={() => change(list.filter((_, n) => n !== i))}>删除</button>
          </div>
          <textarea
            value={cue.text}
            aria-label={"字幕 " + (i + 1)}
            maxLength={120}
            placeholder="说明动作或观察要点"
            onChange={(e) => update(i, { text: e.target.value.split("\n").slice(0, 3).join("\n") })}
          />
          {order === 3 && (
            <div className="helper-tools">
              <select
                aria-label="标注方式"
                value={cue.style || ""}
                onChange={(e) =>
                  update(i, { style: e.target.value as Cue["style"], face: cue.face || "F", cell: cue.cell ?? 0 })
                }
              >
                <option value="">仅字幕</option>
                <option value="arrow">跟随箭头</option>
                <option value="sticker">高亮贴纸</option>
                <option value="piece">高亮整块</option>
                <option value="hide">隐藏整块</option>
                <option value="fade">半透明</option>
              </select>
              {cue.style && (
                <>
                  <select
                    aria-label="标注面"
                    value={cue.face}
                    onChange={(e) => update(i, { face: e.target.value as Cue["face"] })}
                  >
                    {faces.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}面
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="标注位置"
                    value={cue.cell}
                    onChange={(e) => update(i, { cell: Number(e.target.value) })}
                  >
                    {["左上", "上", "右上", "左", "中央", "右", "左下", "下", "右下"].map((name, k) => (
                      <option key={k} value={k}>
                        {name}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}
          {cue.to > total && <small>此区间超过当前动作长度，请调整。</small>}
        </article>
      ))}
      <div className="modal-actions">
        <button onClick={() => change([...list, { from: step, to: total, text: "" }])}>从当前步添加</button>
      </div>
      {order === 3 && <small>按标准已复原魔方选择贴纸，标注会随魔方块运动。</small>}
    </section>
  );
}
