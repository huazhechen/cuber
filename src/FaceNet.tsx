import type World from "./cuber/world";
import { COLORS, FACE } from "./cuber/define";
import type { StickerMap } from "./session";

// Sticker indices follow Cube.serialize() in the original cube orientation.
export const faces = [
  ["U", "上", [6, 7, 8, 15, 16, 17, 24, 25, 26]],
  ["L", "左", [6, 15, 24, 3, 12, 21, 0, 9, 18]],
  ["F", "前", [24, 25, 26, 21, 22, 23, 18, 19, 20]],
  ["R", "右", [26, 17, 8, 23, 14, 5, 20, 11, 2]],
  ["B", "后", [8, 7, 6, 5, 4, 3, 2, 1, 0]],
  ["D", "下", [18, 19, 20, 9, 10, 11, 0, 1, 2]],
] as const;

export function stickersFor(value: StickerMap, solved = false) {
  const result: StickerMap = {};
  for (const [face, , indices] of faces) {
    const group: Record<number, string> = {};
    for (const i of indices) {
      const color = value[face]?.[i];
      group[i] = solved ? face : color && /^[ULFRBD]$/.test(color) ? color : "Gray";
    }
    result[face] = group;
  }
  return result;
}

// Convert a settled, possibly rotated cube into fixed face coordinates.
export function fromFacelets(state: string): StickerMap {
  const map: StickerMap = {};
  for (const [face, , indices] of faces) {
    const group: Record<number, string> = {};
    const offset = "URFDLB".indexOf(face) * 9;
    indices.forEach((index, i) => {
      const color = state[offset + i];
      group[index] = color === "?" ? "Gray" : color;
    });
    map[face] = group;
  }
  return map;
}

export function FaceNet({ map, paint }: { map: StickerMap; paint: (face: string, i: number) => void }) {
  return (
    <div className="face-net">
      {faces.map(([face, label, indices]) => (
        <div key={face} style={{ gridArea: face }}>
          {indices.map((i, n) => (
            <button
              key={i}
              aria-label={label + "面第" + (n + 1) + "格"}
              style={{ background: COLORS[map[face]![i]] }}
              onClick={() => paint(face, i)}
            >
              {n === 4 && <span>{label}</span>}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function applyStickers(world: Pick<World,"cube"|"order">, stickers?: StickerMap) {
  if (stickers && world.order === 3) {
    for (const [face, , indices] of faces)
      for (const i of indices) {
        const color = stickers[face]?.[i];
        if (color && /^[ULFRBD]$/.test(color)) world.cube.stick(i, FACE[face], color);
      }
  }
}
