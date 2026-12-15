import { read, save } from "./session";
import { memo, useEffect, useRef, useState } from "react";
import { Check, Search } from "lucide-react";
import { COLORS } from "./cuber/define";
import algorithms from "./vue/Algs/algs.json";

function category(stage: string, name: string, pattern: string) {
  if (stage === "OLL") {
    const [top, left, right, bottom] = [1, 3, 5, 7].map((i) => pattern[i] === "Y");
    if (top && left && right && bottom) return "十字";
    if ((top && bottom) || (left && right)) return "一字";
    return top || left || right || bottom ? "拐角" : "点形";
  }
  if (stage === "PLL") {
    const family = name[4];
    if ("UHZ".includes(family)) return "仅换棱";
    if ("AE".includes(family)) return "仅换角";
    return "YVN".includes(family) ? "对角换" : "邻角换";
  }
  const n = Number(name.slice(4));
  if (n <= 4) return "基础配对";
  if (n <= 24) return "角棱在顶层";
  if (n <= 30) return "角在底层";
  if (n <= 36) return "棱在中层";
  return "角棱在槽内";
}

export const stages = algorithms.map(({ name, strip, items }) => ({
  name,
  strip,
  cases: items.map((item) => ({ ...item, category: category(name, item.name, item.pattern) })),
}));

type Case = (typeof stages)[number]["cases"][number];

export function stageOf(item: Case) {
  return stages.find((group) => group.cases.includes(item))!;
}

export function savedCase() {
  let last = new URLSearchParams(location.search).get("case");
  if (!last) {
    try {
      const stored = localStorage.getItem("cfop.case");
      last = stored?.startsWith('"') ? read<string>("cfop.case", "") : stored;
    } catch {
      last = null;
    }
  }
  for (const group of stages) {
    const item = group.cases.find((candidate) => candidate.name === last);
    if (item) return item;
  }
  return stages[1].cases[0];
}

const cardColors: Record<string, string> = {
  Y: "#ffd600",
  ".": "#404040",
  O: "#ff6d00",
  B: "#0d47a1",
  R: "#b71c1c",
  G: "#00a020",
};

// PDF coordinates normalized to a 96-unit square. The rim is encoded clockwise
// from back left. A dash deliberately leaves a sticker out of the recognition cue.
const rim = ["3,-18 1,0 31,0 32,-18", "34,-18 33,0 63,0 62,-18", "64,-18 65,0 95,0 93,-18"];

export function CardDiagram({ pattern }: { pattern: string }) {
  return (
    <svg className="case-diagram" viewBox="-19 -19 134 134" aria-hidden="true" strokeLinejoin="round">
      <g stroke="black" strokeWidth=".954">
        {pattern
          .slice(9)
          .split("")
          .map(
            (color, i) =>
              color !== "-" && (
                <polygon
                  key={i}
                  transform={`rotate(${90 * Math.floor(i / 3)} 48 48)`}
                  points={rim[i % 3]}
                  fill={cardColors[color]}
                />
              ),
          )}
        <rect width="96" height="96" />
      </g>
      {pattern
        .slice(0, 9)
        .split("")
        .map((color, i) => (
          <rect
            key={i}
            x={2 + (i % 3) * 32}
            y={2 + Math.floor(i / 3) * 32}
            width="28"
            height="28"
            fill={cardColors[color]}
          />
        ))}
    </svg>
  );
}

// Project the geometry once. All 41 cases share the same camera and sticker paths.
function projectPair() {
  const yaw = 0.645,
    pitch = 0.52,
    distance = 10;
  const sinY = Math.sin(yaw),
    cosY = Math.cos(yaw);
  const sinP = Math.sin(pitch),
    cosP = Math.cos(pitch);
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;

  // Match Cube.serialize(): U runs back to front, R runs front to back, F runs left to right.
  const planes = [
    { hidden: "#b7c4d5", point: (u: number, v: number) => [u, 1.5, v] },
    { hidden: "#75869e", point: (u: number, v: number) => [1.5, -v, -u] },
    { hidden: "#94a6bc", point: (u: number, v: number) => [u, -v, 1.5] },
  ];
  const faces = planes.map(({ hidden, point }) => {
    function project(u: number, v: number) {
      const [x, y, z] = point(u - 1.5, v - 1.5);
      const depth = x * sinY + z * cosY;
      const scale = distance / (distance - depth * cosP - y * sinP);
      const px = (x * cosY - z * sinY) * scale;
      const py = (depth * sinP - y * cosP) * scale;
      left = Math.min(left, px);
      right = Math.max(right, px);
      top = Math.min(top, py);
      bottom = Math.max(bottom, py);
      return px.toFixed(4) + " " + py.toFixed(4);
    }
    function tile(u: number, v: number, size: number, r: number) {
      const p = (x: number, y: number) => project(u + x, v + y);
      const far = size - r;
      return [
        `M${p(r, 0)} L${p(far, 0)} Q${p(size, 0)} ${p(size, r)}`,
        `L${p(size, far)} Q${p(size, size)} ${p(far, size)}`,
        `L${p(r, size)} Q${p(0, size)} ${p(0, far)}`,
        `L${p(0, r)} Q${p(0, 0)} ${p(r, 0)} Z`,
      ].join(" ");
    }
    return {
      hidden,
      base: tile(0, 0, 3, 0.08),
      stickers: Array.from({ length: 9 }, (_, i) => tile((i % 3) + 0.048, Math.floor(i / 3) + 0.048, 0.904, 0.125)),
    };
  });
  const pad = 0.145;
  const viewBox = [left - pad, top - pad, right - left + 2 * pad, bottom - top + 2 * pad].join(" ");
  return { faces, viewBox };
}

const pair = projectPair();
const PairDiagram = memo(function PairDiagram({ pattern }: { pattern: string }) {
  return (
    <svg className="case-diagram pair-diagram" viewBox={pair.viewBox} aria-hidden="true">
      {pair.faces.map(({ base, hidden, stickers }, face) => (
        <g key={face}>
          <path d={base} fill="#1b2738" stroke="#1b2738" strokeLinejoin="round" strokeWidth=".056" />
          {stickers.map((d, i) => (
            <path key={i} d={d} fill={COLORS[pattern[face * 9 + i]] || hidden} />
          ))}
        </g>
      ))}
    </svg>
  );
});

export function CaseDiagram({ item }: { item: Case }) {
  return item.name.startsWith("F2L") ? <PairDiagram pattern={item.pattern} /> : <CardDiagram pattern={item.pattern} />;
}

export function CaseBrowser({ current, onSelect }: { current: Case; onSelect: (item: Case) => void }) {
  const [stage, setStage] = useState(() => stageOf(current));
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const grid = useRef<HTMLDivElement>(null);
  const query = search.trim().toLowerCase().replace(/[\s-]/g, "");
  const visible = stage.cases.filter(
    (item) =>
      (!filter || item.category === filter) &&
      (item.name.toLowerCase().replace("-", "").includes(query) || item.category.includes(query)),
  );
  useEffect(() => {
    if (!grid.current) return;
    grid.current.scrollTop = 0;
    if (!filter && !search) grid.current.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }, [stage, filter, search]);

  return (
    <div className="alg-layout">
      <div className="settings-tabs compact">
        {stages.map((group) => (
          <button
            key={group.name}
            className={stage === group ? "selected" : ""}
            aria-pressed={stage === group}
            onClick={() => {
              setStage(group);
              setFilter("");
              setSearch("");
            }}
          >
            {group.name} <small>{group.cases.length}</small>
          </button>
        ))}
      </div>
      <div className="case-filters">
        <select aria-label="按图形分类" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">全部类型</option>
          {Array.from(new Set(stage.cases.map((item) => item.category))).map((label) => (
            <option key={label}>{label}</option>
          ))}
        </select>
        <div>
          <Search size={16} />
          <input
            type="search"
            aria-label="查找公式"
            placeholder="搜索编号或类型"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      <div className="alg-grid" ref={grid}>
        {visible.map((item) => (
          <button key={item.name} aria-current={current === item} onClick={() => onSelect(item)}>
            <strong>{item.name}</strong>
            {current === item && <Check size={16} strokeWidth={3} />}
            <CaseDiagram item={item} />
            <span>
              {item.origin.split(" ").map((part, i) => (
                <b key={i}>{part.replace(/'/g, "′").replace(/([a-zA-Z][2-3′]*)(?=[a-zA-Z])/g, "$1 ")}</b>
              ))}
            </span>
          </button>
        ))}
        {!visible.length && (
          <button
            className="case-empty"
            onClick={() => {
              setSearch("");
              setFilter("");
            }}
          >
            未找到公式，清除筛选
          </button>
        )}
      </div>
    </div>
  );
}

type Progress = {
  note?: string;
  reviewed?: number;
  recognitionMs?: number;
  star?: boolean;
  custom?: string;
  level?: number;
  due?: number;
  missed?: boolean;
};
type Book = Record<string, Progress>;
const allCases = stages.reduce<Case[]>((list, s) => list.concat(s.cases), []);

export function useStudy(current: Case, select: (item: Case) => void) {
  const [book, setBook] = useState(() => read<Book>("cfop.progress", {}));
  const [queue, setQueue] = useState<Case[]>([]);
  const [shown, setShown] = useState(false);
  const [setup, setSetup] = useState(false);
  const [count, setCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const info = book[current.name] || {};
  const stage = stageOf(current);
  const favorites = allCases.filter((c) => book[c.name]?.star);
  const due = allCases.filter((c) => (book[c.name]?.due ?? Infinity) <= Date.now());
  const mistakes = allCases.filter((c) => book[c.name]?.missed);
  const today = new Date().setHours(0, 0, 0, 0);
  const pending = allCases.filter((c) => (book[c.name]?.reviewed || 0) < today);
  const quota = Math.max(0, 10 - (allCases.length - pending.length));
  const daily = [...due.filter((c) => pending.includes(c)), ...pending.filter((c) => !book[c.name]?.due)].slice(
    0,
    quota,
  );
  const began = useRef(0);
  const [hint, setHint] = useState(false);
  const active = queue.length > 0;
  useEffect(() => {
    if (active && !shown) {
      began.current = performance.now();
      setHint(false);
    }
  }, [active, shown, current]);
  function update(change: Progress) {
    const data = { ...book, [current.name]: { ...info, ...change } };
    setBook(data);
    save("cfop.progress", data);
  }
  function start(items: Case[]) {
    const next = items.slice();
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setQueue(next);
    setShown(false);
    setCount(0);
    setSetup(false);
    setFinished(false);
    select(next[0]);
  }
  function grade(pass: boolean) {
    const level = pass ? Math.min((info.level || 0) + 1, 5) : 0;
    update({ reviewed: Date.now(), level, missed: !pass, due: Date.now() + [0, 1, 3, 7, 14, 30][level] * 86400000 });
    const next = queue.slice(1);
    if (!pass) next.push(current);
    setQueue(next);
    setShown(false);
    if (pass) setCount(count + 1);
    if (next.length) select(next[0]);
    else {
      setFinished(true);
      setSetup(true);
    }
  }
  const groups: [string, Case[]][] = [
    ["今日计划", daily],
    ["当前图形 · " + current.category, stage.cases.filter((c) => c.category === current.category)],
    [stage.name + " 全部", stage.cases],
    ["我的收藏", favorites],
    ["错题本", mistakes],
    ["到期复习", due],
  ];
  return {
    active,
    prompt: hint
      ? current.category + " · " + (info.note || current.origin.split(" ")[0])
      : "观察当前局面，回忆对应手法",
    hidden: active && !shown,
    info,
    setup,
    open: () => {
      setFinished(false);
      setSetup(true);
    },
    close: () => setSetup(false),
    toggle: () => update({ star: !info.star }),
    change: (value: string, note: string) => update({ note, custom: value === current.origin ? undefined : value }),
    formula: (item: Case) => book[item.name]?.custom || item.origin,
    menu: (
      <section className="study">
        {finished && <p role="status">本轮完成！共通过 {count} 张，明天可以回来复习。</p>}
        <div className="summary">
          {stages.map((s) => (
            <span key={s.name}>
              {s.name}
              <b>
                {s.cases.filter((c) => book[c.name]?.level).length} / {s.cases.length}
              </b>
            </span>
          ))}
        </div>
        <p>
          今日计划每天最多 10
          张，优先复习到期题。看图回忆手法，查看标准答案后自评。选“再练”会在本轮重复，选“会了”会安排间隔复习。
        </p>
        {groups.map(([label, items]) => (
          <button key={label} disabled={!items.length} onClick={() => start(items)}>
            {label}
            <b>{items.length} 张　›</b>
          </button>
        ))}
      </section>
    ),
    controls: active && (
      <div className="study-row">
        <span>
          通过 {count} · 剩余 {queue.length}
        </span>
        {!shown ? (
          <>
            <button onClick={() => setHint(!hint)}>提示</button>
            <button
              className="selected"
              onClick={() => {
                update({ recognitionMs: Math.round(performance.now() - began.current) });
                setShown(true);
              }}
            >
              查看答案
            </button>
          </>
        ) : (
          <>
            <button onClick={() => grade(false)}>再练</button>
            <button className="selected" onClick={() => grade(true)}>
              会了
            </button>
          </>
        )}
        <button onClick={() => setQueue([])}>退出</button>
      </div>
    ),
  };
}
