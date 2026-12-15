import { isKind, parse as parseMoves } from "./puzzles/model";
import { useState } from "react";
import { localKeys } from "./session";
import Util from "./common/util";

type Snapshot = Record<string, string>;
function collect() {
  const values: Snapshot = {};
  for (const key of localKeys) {
    const raw = localStorage.getItem(key);
    if (raw !== null) values[key] = raw;
  }
  return values;
}
function parse(text: string): Snapshot {
  const file = JSON.parse(text);
  if (file.format !== "Cuber-local-1" || !file.values || !Object.keys(file.values).length) throw Error();
  for (const [key, raw] of Object.entries(file.values)) {
    if (!localKeys.includes(key) || typeof raw !== "string") throw Error();
    if (key === "cfop.case" && /^(F2L|PLL|OLL)-[A-Za-z0-9]+$/.test(raw)) continue;
    const data = JSON.parse(raw);
    if (key === "onboarded") {
      if (typeof data !== "boolean") throw Error();
      continue;
    }
    if (key === "cfop.case") {
      if (typeof data !== "string") throw Error();
      continue;
    }
    if (!data || typeof data !== "object") throw Error();
    if (
      key === "scores" &&
      (!Array.isArray(data) ||
        data.some((s) => !s || typeof s.action !== "string" || typeof s.scene !== "string" || !Number.isFinite(s.ms)))
    )
      throw Error();
    if (key === "puzzle.active") {
      if (data.kind !== null && !isKind(data.kind)) throw Error();
    } else if (key.startsWith("puzzle.")) {
      const kind = key.slice(7);
      if (
        !isKind(kind) ||
        typeof data.scene !== "string" ||
        typeof data.action !== "string" ||
        !Number.isFinite(data.start) ||
        !Number.isFinite(data.end)
      )
        throw Error();
      parseMoves(kind, data.scene);
      parseMoves(kind, data.action);
    }
    if (key === "scores")
      for (const score of data) {
        if (score.puzzle === undefined) continue;
        if (!isKind(score.puzzle)) throw Error();
        parseMoves(score.puzzle, score.scene);
        parseMoves(score.puzzle, score.action);
      }
    if (key === "race" && (!Array.isArray(data.entries) || typeof data.scene !== "string")) throw Error();
    if (key === "director.draft" && (!Array.isArray(data.cues ?? []) || typeof data.action !== "string")) throw Error();
    if (key === "cfop.progress" && Object.values(data).some((v) => !v || typeof v !== "object")) throw Error();
    if (key === "playground" && typeof data.history !== "string") throw Error();
  }
  return file.values;
}
function restore(snapshot: Snapshot) {
  for (const k of localKeys) if (!(k in snapshot)) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(snapshot)) localStorage.setItem(k, v);
}
export function Backup() {
  const [pending, setPending] = useState<Snapshot>();
  const [status, setStatus] = useState("");
  return (
    <>
      <h3>本机备份</h3>
      <p>把成绩、竞赛、公式进度、草稿、录色、练习与设置保存为 JSON。文件没有加密，请自行保管。</p>
      <button
        onClick={() => {
          try {
            const text = JSON.stringify({ format: "Cuber-local-1", values: collect() });
            Util.DOWNLOAD("cuber-local", "json", URL.createObjectURL(new Blob([text], { type: "application/json" })));
          } catch {
            setStatus("无法读取本机数据。");
          }
        }}
      >
        导出本地备份
      </button>
      <h3>恢复数据</h3>
      <input
        type="file"
        aria-label="选择备份"
        accept=".json"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          setPending(undefined);
          setStatus("");
          if (!file) return;
          try {
            setPending(parse(await file.text()));
          } catch {
            setStatus("文件无效，未更改本机数据。");
          }
        }}
      />
      {pending && (
        <>
          <p>包含 {JSON.parse(pending.scores || "[]").length} 条成绩。恢复会替换本机现有数据并刷新，建议先导出。</p>
          <button onClick={() => setPending(undefined)}>取消</button>
          <button
            className="danger"
            onClick={() => {
              try {
                const old = collect();
                try {
                  restore(pending);
                } catch {
                  restore(old);
                  setStatus("空间不足，已回退。");
                  return;
                }
                location.reload();
              } catch {
                setStatus("存储不可用，请检查浏览器设置。");
              }
            }}
          >
            确认替换本机数据
          </button>
        </>
      )}
      <p role="status">{status}</p>
    </>
  );
}
