import { Kind, names } from "./puzzles/model";
import { Goal, analyze } from "./training";
import type { StickerMap } from "./session";
import { useState } from "react";
import { playerLink, read, save } from "./session";
import Util from "./common/util";

type Score = {
  puzzle?: Kind;
  manual?: boolean;
  smart?: boolean;
  stickers?: StickerMap;
  goal?: Goal;
  base?: string;
  ticks?: number[];
  order: number;
  date: number;
  scene: string;
  action: string;
  ms: number;
  moves: number;
  penalty?: "DNF" | "+2";
};
const time = (s: Score) => (s.penalty === "DNF" ? Infinity : s.ms + (s.penalty ? 2000 : 0));
const display = (n: number) => (Number.isFinite(n) ? (n / 1000).toFixed(2) + " s" : "DNF");
export function average(times: number[], n: number) {
  if (times.length < n) return "—";
  const middle = times
    .slice(0, n)
    .sort((a, b) => a - b)
    .slice(1, -1);
  return display(middle.reduce((sum, t) => sum + t, 0) / (n - 2));
}

function records() {
  const data = read<Score[]>("scores", []);
  return Array.isArray(data) ? data.filter((s) => s && Number.isFinite(s.ms) && typeof s.action === "string") : [];
}

export function recordScore(score: Score) {
  save("scores", [score, ...records()]);
}

export function Scores({
  puzzle,
  order,
  retry,
}: {
  puzzle?: Kind;
  order: number;
  retry: (scene: string, goal?: Goal, base?: string) => void;
}) {
  const [all, setAll] = useState(records);
  const [category, setCategory] = useState("虚拟练习");
  const manual = category === "实体计时";
  const list = all.filter(
    (s) =>
      s.puzzle === puzzle &&
      s.order === order &&
      (s.goal || (s.smart ? "蓝牙" : s.manual ? "实体计时" : "虚拟练习")) === category,
  );
  const times = list.map(time);
  function mark(row: Score, penalty: Score["penalty"]) {
    const next = all.map((s) => (s === row ? { ...s, penalty } : s));
    save("scores", next);
    setAll(next);
  }
  function download() {
    const csv = [
      "日期,魔方,原始毫秒,判罚,步数,打乱,复原",
      ...list.map((s) =>
        [
          new Date(s.date).toISOString(),
          puzzle ? names[puzzle] : order,
          s.ms,
          s.penalty ?? "",
          s.moves,
          s.scene,
          s.action,
        ]
          .map((v) => '"' + String(v).replace(/"/g, '""') + '"')
          .join(","),
      ),
    ].join("\r\n");
    Util.DOWNLOAD("cuber", "csv", URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv" })));
  }
  return (
    <section className="records">
      <div className="button-grid">
        {["虚拟练习", "实体计时", ...(!puzzle && order === 3 ? ["蓝牙", "Cross", "F2L", "每日挑战"] : [])].map(
          (label) => (
            <button key={label} className={category === label ? "selected" : ""} onClick={() => setCategory(label)}>
              {label}
            </button>
          ),
        )}
      </div>
      <div className="summary">
        <span>
          个人最佳<b>{times.length ? display(Math.min(...times)) : "—"}</b>
        </span>
        <span>
          Ao5<b>{average(times, 5)}</b>
        </span>
        <span>
          Ao12<b>{average(times, 12)}</b>
        </span>
      </div>
      <Trend times={times} />
      <div className="helper-tools">
        {puzzle ? names[puzzle] : order + " 阶"} · {list.length} 局
        <button disabled={!list.length} onClick={download}>
          导出 CSV
        </button>
      </div>
      {!list.length && <p>完成一次复原后，成绩和复盘会保存在此浏览器。</p>}
      {list.map((s) => (
        <article key={s.date}>
          <div>
            <strong>{display(time(s))}</strong>
            {manual ? (
              <small>{s.scene}</small>
            ) : (
              <>
                　{s.moves} 步 · {((1000 * s.moves) / Math.max(s.ms, 1)).toFixed(1)} TPS
              </>
            )}
            <small>{new Date(s.date).toLocaleString()}</small>
          </div>
          <div className="helper-tools">
            <select
              aria-label="判罚"
              value={s.penalty || ""}
              onChange={(e) => mark(s, e.target.value as Score["penalty"])}
            >
              <option value="">正常</option>
              <option>+2</option>
              <option>DNF</option>
            </select>
            {!manual && (
              <button
                onClick={() =>
                  window.open(playerLink(order, { puzzle, scene: s.scene, action: s.action, stickers: s.stickers }))
                }
              >
                复盘
              </button>
            )}
            {!s.smart && (
              <button onClick={() => retry(s.scene, s.goal, s.base)}>{manual ? "虚拟重练" : "同局重练"}</button>
            )}
          </div>
          {!puzzle && order === 3 && !manual && !s.smart && <Breakdown score={s} />}
        </article>
      ))}
      <small>
        {!manual && "首次转层开始计时，整转不计步，切换页面继续计时。"}平均值去掉最快和最慢各一局，DNF 视为最慢。
      </small>
    </section>
  );
}

function Trend({ times }: { times: number[] }) {
  const values = times.filter(Number.isFinite).slice(0, 30).reverse();
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const range = Math.max(1, Math.max(...values) - lo);
  const points = values.map((v, i) => [5 + (i * 290) / (values.length - 1), 72 - ((v - lo) * 64) / range]);
  return (
    <>
      <small>最近 {values.length} 次有效用时 · 从左到右</small>
      <svg viewBox="0 0 300 80" className="trend" role="img" aria-label="用时趋势">
        <polyline points={points.map((p) => p.join(",")).join(" ")} stroke="currentColor" strokeWidth="2" fill="none" />
        {points.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="3" fill="currentColor">
            <title>{display(values[i])}</title>
          </circle>
        ))}
      </svg>
    </>
  );
}

function Breakdown({ score }: { score: Score }) {
  const [result, setResult] = useState<ReturnType<typeof analyze>>();
  const [base, setBase] = useState(score.base || "U");
  const calculate = (side: string) => {
    setBase(side);
    setResult(analyze(score.scene, score.action, side, score.ticks, score.ms));
  };
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !result) calculate(base);
      }}
    >
      <summary>阶段分析</summary>
      <div className="helper-tools">
        按最后一次完成分段
        <select aria-label="分析底色" value={base} onChange={(e) => calculate(e.target.value)}>
          <option value="U">白底</option>
          <option value="D">黄底</option>
        </select>
      </div>
      {result
        ?.filter((row) => row.complete)
        .map((row) => (
          <div className="helper-tools" key={row.stage}>
            <strong>{row.stage}</strong>
            <span>{row.steps} 步</span>
            {row.ms !== undefined && <span>{display(row.ms)}</span>}
            <button
              onClick={() => {
                const url = new URL(playerLink(3, { scene: score.scene, action: score.action }));
                url.searchParams.set("step", String(row.from));
                window.open(url.href);
              }}
            >
              定位
            </button>
          </div>
        ))}
    </details>
  );
}
