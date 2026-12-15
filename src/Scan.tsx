import { useRef, useState } from "react";
import { faces } from "./FaceNet";
import { COLORS } from "./cuber/define";

const palette = ["U", "R", "L", "D", "F", "B"];

// Sample a small patch near each cell centre to avoid sticker borders.
function sample(ctx: CanvasRenderingContext2D, index: number) {
  const pixels = ctx.getImageData((index % 3) * 100 + 40, Math.floor(index / 3) * 100 + 40, 20, 20).data;
  const channels = [0, 1, 2].map((c) => {
    const values = [];
    for (let i = c; i < pixels.length; i += 4) values.push(pixels[i]);
    return values.sort((a, b) => a - b)[200];
  });
  const [r, g, b] = channels;
  const hi = Math.max(...channels),
    lo = Math.min(...channels),
    range = hi - lo;
  if (hi < 35) return "Gray";
  if (range < hi * 0.22) return "U";
  const hue = (360 + 60 * (hi === r ? (g - b) / range : hi === g ? (b - r) / range + 2 : (r - g) / range + 4)) % 360;
  if (hue < 14 || hue >= 325) return "R";
  if (hue < 42) return "L";
  if (hue < 78) return "D";
  if (hue < 175) return "F";
  return "B";
}

export default function Scan({ apply }: { apply: (face: string, cells: Record<number, string>) => void }) {
  const [side, setSide] = useState(2);
  const [colors, setColors] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [face, label, indices] = faces[side];
  const canvas = useRef<HTMLCanvasElement>(null);
  async function load(file: File) {
    setError(false);
    try {
      const image = await createImageBitmap(file);
      if (!canvas.current) {
        image.close();
        return;
      }
      const ctx = canvas.current.getContext("2d")!;
      const size = Math.min(image.width, image.height);
      ctx.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 300, 300);
      image.close();
      setColors(indices.map((_, i) => sample(ctx, i)));
    } catch {
      setError(true);
      setColors([]);
    }
  }
  return (
    <section className="scan">
      <div className="button-grid">
        {faces.map(([, name], i) => (
          <button key={name} className={side === i ? "selected" : ""} onClick={() => setSide(i)}>
            {name}面
          </button>
        ))}
      </div>
      <p>
        正对{label}面拍摄，让九格填满照片中央正方形。保持{face === "U" ? "后" : face === "D" ? "前" : "上"}
        面朝上，避免反光。照片只在本机处理。
      </p>
      <input
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="选择魔方照片"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void load(file);
          e.target.value = "";
        }}
      />
      {error && <p role="alert">照片读取失败，请选择 JPG 或 PNG 图片。</p>}
      <div className="scan-preview" hidden={!colors.length}>
        <canvas width={300} height={300} ref={canvas} />
        <div>
          {colors.map((color, i) => (
            <button
              key={i}
              aria-label={"修正第" + (i + 1) + "格"}
              style={{ background: COLORS[color] }}
              onClick={() => setColors(colors.map((c, n) => (n === i ? palette[(palette.indexOf(c) + 1) % 6] : c)))}
            />
          ))}
        </div>
      </div>
      {!!colors.length && <small>识别结果仅供参考。点色块切换颜色，确认方向和颜色后再应用。</small>}
      <div className="modal-actions">
        <button
          disabled={colors.length !== 9}
          className="selected"
          onClick={() => {
            const cells: Record<number, string> = {};
            indices.forEach((n, i) => (cells[n] = colors[i]));
            apply(face, cells);
          }}
        >
          应用到{label}面
        </button>
      </div>
    </section>
  );
}
