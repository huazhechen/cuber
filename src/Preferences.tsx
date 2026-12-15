import { useRef, useState } from "react";
import { COLORS } from "./cuber/define";
import type { AppContext } from "./Shell";
import { PreferanceData } from "./data";

const fields = [
  "scale",
  "perspective",
  "angle",
  "gradient",
  "stickerEmission",
  "frames",
  "sensitivity",
  "thickness",
  "mirror",
  "hollow",
  "arrow",
  "shadow",
  "dark",
] as const;

export function Preferences({ ctx, refresh }: { ctx: AppContext; refresh: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  function download() {
    const settings: Record<string, boolean | number> = {};
    for (const field of fields) settings[field] = ctx.preferance[field];
    const file = new Blob([JSON.stringify({ version: 1, settings, colors: COLORS }, null, 2)], {
      type: "application/json",
    });
    const link = document.createElement("a");
    link.download = "cuber-settings.json";
    link.href = URL.createObjectURL(file);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  async function upload(file: File) {
    try {
      const { version, settings, colors } = JSON.parse(await file.text());
      if (version !== 1) throw Error();
      for (const field of fields) {
        const value = settings[field];
        if (typeof value !== typeof PreferanceData.DEFAULT[field]) throw Error();
        if (
          typeof value === "number" &&
          (!Number.isInteger(value) || value < 0 || value > 100 || (field === "frames" && (value < 4 || value > 60)))
        )
          throw Error();
      }
      for (const key in COLORS)
        if (typeof colors[key] !== "string" || !/^#[0-9a-f]{6}$/i.test(colors[key])) throw Error();
      for (const field of fields) Reflect.set(ctx.preferance, field, settings[field]);
      for (const key in COLORS) ctx.palette.color(key, colors[key]);
      ctx.palette.save();
      refresh();
      setStatus("配置已导入");
    } catch {
      setStatus("无法读取，请使用魔方栈导出的配置文件。");
    }
  }
  function preset(frames: number, mirror: boolean) {
    ctx.preferance.frames = frames;
    ctx.preferance.mirror = mirror;
    refresh();
    setStatus("已调整动画帧数和镜面显示");
  }
  return (
    <>
      <div className="button-grid">
        <button onClick={() => preset(8, false)}>快速练习</button>
        <button onClick={() => preset(35, true)}>慢速教学</button>
        <button onClick={download}>导出配置</button>
        <button onClick={() => input.current?.click()}>导入配置</button>
      </div>
      <input
        hidden
        type="file"
        ref={input}
        accept=".json"
        aria-label="配置文件"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = "";
        }}
      />
      <small role="status">{status || "配置包含镜头、控制、显示和配色。导入后将替换当前设置。"}</small>
    </>
  );
}
