import { lazy, Suspense, useState } from "react";
import { ArrowRight, Bluetooth, CalendarDays, Database, Plus, Trophy } from "lucide-react";
import { Timer } from "./Timer";
import { read, save } from "./session";
import { daily, Goal, today } from "./training";
import { stages } from "./Cfop";
import { COLORS } from "./cuber/define";
import { Backup } from "./Backup";

const Smart = lazy(() => import("./Smart"));
type Entry = { name: string; ms: number; penalty?: "DNF" | "+2" };
type Match = { order: number; scene: string; entries: Entry[] };
const total = (p: Entry) => (p.penalty === "DNF" ? Infinity : p.ms + (p.penalty ? 2000 : 0));
function Race({ order, scramble }: { order: number; scramble: () => string }) {
  const [race, setRace] = useState<Match>(() => read("race", { order, scene: scramble(), entries: [] }));
  const [name, setName] = useState("");
  const [playing, setPlaying] = useState(false);
  const commit = (next: Match) => {
    save("race", next);
    setRace(next);
  };
  const sorted = race.entries.slice().sort((a, b) => total(a) - total(b));
  return (
    <>
      <h3>同机竞赛 · {race.order} 阶</h3>
      <p>每位选手按同一公式打乱实体魔方，依次计时。成绩保存在本机排行榜。</p>
      {playing ? (
        <>
          <b>当前选手　{name}</b>
          <Timer
            order={race.order}
            scramble={() => race.scene}
            onFinish={(ms, penalty) => {
              commit({ ...race, entries: [...race.entries, { name: name.trim(), ms, penalty }] });
              setName("");
              setPlaying(false);
            }}
          />
          <button onClick={() => setPlaying(false)}>取消本次</button>
        </>
      ) : (
        <>
          <div className="helper-tools">
            <input
              type="text"
              aria-label="选手昵称"
              maxLength={20}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="选手昵称"
            />
            <button
              disabled={!name.trim() || race.entries.some((e) => e.name === name.trim())}
              onClick={() => setPlaying(true)}
            >
              准备计时
            </button>
          </div>
          <ol>
            {sorted.map((e) => (
              <li key={e.name}>
                <div className="helper-tools">
                  {e.name}
                  <b>{Number.isFinite(total(e)) ? (total(e) / 1000).toFixed(2) + " s" : "DNF"}</b>
                  <select
                    aria-label={e.name + " 判罚"}
                    value={e.penalty || ""}
                    onChange={(ev) =>
                      commit({
                        ...race,
                        entries: race.entries.map((row) =>
                          row === e ? { ...row, penalty: ev.target.value as Entry["penalty"] } : row,
                        ),
                      })
                    }
                  >
                    <option value="">正常</option>
                    <option>+2</option>
                    <option>DNF</option>
                  </select>
                </div>
              </li>
            ))}
          </ol>
          <button
            onClick={() => {
              if (!sorted.length || confirm("清空本轮排名并生成新打乱？"))
                commit({ scene: scramble(), entries: [], order });
            }}
          >
            新一轮 · {order} 阶
          </button>
        </>
      )}
    </>
  );
}
export default function LocalTools({
  order,
  scramble,
  start,
}: {
  order: number;
  scramble: () => string;
  start: (goal: Goal, scene: string, base: string) => void;
}) {
  const [tab, setTab] = useState("训练");
  const [base, setBase] = useState("U");
  const pick = () => {
    const group = stages.find((s) => s.name === "F2L")!.cases;
    const item = group[Math.floor(Math.random() * group.length)];
    return (base === "U" ? "x2 " : "") + "(" + item.origin + ")'";
  };
  const results = read<{ scene: string; ms: number; goal: Goal }[]>("scores", []).filter(
    (s) => s.goal === "每日挑战" && s.scene === daily(),
  );
  return (
    <section className="local-tools">
      <nav>
        {["训练", "竞赛", "蓝牙", "备份"].map((label, i) => (
          <button key={label} className={tab === label ? "selected" : ""} onClick={() => setTab(label)}>
            {[<Plus />, <Trophy />, <Bluetooth />, <Database />][i]}
            {label}
          </button>
        ))}
      </nav>
      {tab === "训练" && (
        <>
          <h3>每日挑战 · {today()}</h3>
          <p>{daily()}</p>
          <button className="challenge" onClick={() => start("每日挑战", daily(), base)}>
            <CalendarDays />
            挑战今日打乱 <ArrowRight />
          </button>
          <p>
            {results.length
              ? "已完成 " +
                results.length +
                " 次 · 最快 " +
                (Math.min(...results.map((s) => s.ms)) / 1000).toFixed(2) +
                " 秒"
              : "每天一组固定打乱，不限重试次数。"}
          </p>
          <h3>三阶专项</h3>
          <div className="helper-tools">
            目标底色
            {["U", "D"].map((side) => (
              <button key={side} aria-pressed={base === side} onClick={() => setBase(side)}>
                <i style={{ background: COLORS[side] }} />
                {side === "U" ? "白底" : "黄底"}
                {base === side ? " ✓" : ""}
              </button>
            ))}
          </div>
          <div className="button-grid">
            <button onClick={() => start("Cross", "*", base)}>十字训练</button>
            <button onClick={() => start("F2L", pick(), base)}>F2L 配对</button>
          </div>
          <p>目标达成自动停表。开始会替换当前练习，专项成绩单独统计。</p>
        </>
      )}
      {tab === "竞赛" && <Race order={order} scramble={scramble} />}
      {tab === "蓝牙" && (
        <Suspense fallback="加载中…">
          <Smart />
        </Suspense>
      )}
      {tab === "备份" && <Backup />}
    </section>
  );
}
