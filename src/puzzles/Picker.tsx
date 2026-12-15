import { memo } from "react";
import { Vector3 } from "three";
import { geometry, Kind, kinds, names } from "./model";
import { pose } from "./view";
import { save } from "../session";

export function choose(kind: Kind | number) {
  const url = new URL(location.href);
  save("puzzle.active", { kind: typeof kind === "number" ? null : kind });
  url.search = typeof kind === "number" ? "?mode=playground&order=" + kind : "?mode=playground&puzzle=" + kind;
  location.assign(url.href);
}

const Thumbnail = memo(function Thumbnail({ kind }: { kind: Kind }) {
  const q = pose(kind);
  const project = (p: Vector3) => {
    const v = p.clone().applyQuaternion(q);
    return [v.x, -v.y].map((n) => n / (1 - v.z / 10));
  };
  const stickers = geometry(kind)
    .pieces.flatMap((p) => p.polys)
    .filter((f) => f.color && f.normal.clone().applyQuaternion(q).z > 0.11);
  const points = stickers.map((f) => f.points.map(project));
  const xs = points.flat().map((p) => p[0]),
    ys = points.flat().map((p) => p[1]);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const factor = 54 / Math.max(Math.max(...xs) - left, Math.max(...ys) - top);
  const cx = (left + Math.max(...xs)) / 2,
    cy = (top + Math.max(...ys)) / 2;
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden="true">
      {stickers.map((f, i) => (
        <polygon
          key={i}
          points={points[i].map(([x, y]) => [30 + (x - cx) * factor, 30 + (y - cy) * factor].join(",")).join(" ")}
          fill={kind === "mirror" ? (f.normal.y ? "#eef4ff" : f.normal.z ? "#becde0" : "#899db6") : f.color}
          stroke="#1a2636"
          strokeLinejoin="round"
          strokeWidth="1.15"
        />
      ))}
    </svg>
  );
});
export function Picker({ current }: { current?: Kind }) {
  return (
    <div className="puzzle-picker">
      <strong>异形魔方</strong>
      <div className="button-grid">
        {kinds.map((k) => (
          <button key={k} className={k === current ? "selected" : ""} onClick={() => choose(k)}>
            <Thumbnail kind={k} />
            {names[k]}
          </button>
        ))}
      </div>
    </div>
  );
}
