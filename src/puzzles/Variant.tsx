import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  History,
  Menu,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Timer as TimerIcon,
  Trophy,
} from "lucide-react";
import { IconButton, Modal, modeLabels, openMode } from "../Shell";
import { recordScore, Scores } from "../Scores";
import { Timer } from "../Timer";
import { Backup } from "../Backup";
import { Drama, playerLink, read, save } from "../session";
import { homeTurns, geometry, inverse, Kind, names, notation, parse, Puzzle, scramble } from "./model";
import { choose, Picker } from "./Picker";
import { createView } from "./view";

type Round = { scene: string; action: string; start: number; end: number; gold: boolean; free: boolean };
const turns = (list: string[]) => list.filter((t) => !/^[xyz]/.test(t)).length;
function load(kind: Kind, replay?: Drama) {
  const model = new Puzzle(kind);
  const saved = read<Partial<Round>>("puzzle." + kind, {});
  const round: Round = { scene: "", action: "", start: 0, end: 0, gold: saved.gold === true, free: true };
  let sequence: string[] = [],
    error = "";
  try {
    const scene = replay?.scene ?? saved.scene ?? "";
    const action = replay?.action ?? saved.action ?? "";
    const initial = parse(kind, scene);
    sequence = parse(kind, action);
    model.setup(initial);
    round.free = model.solved;
    round.scene = scene;
    round.action = sequence.join(" ");
    if (!replay) {
      for (const token of sequence) model.apply(token);
      if (typeof saved.start === "number" && saved.start > 0) round.start = saved.start;
      if (typeof saved.end === "number" && saved.end > 0) round.end = saved.end;
    }
  } catch {
    model.setup([]);
    sequence = [];
    error = replay ? "复盘公式无效。" : "存档无法读取，已显示初始状态。";
  }
  return { round, model, sequence, error };
}
type Panel =
  | "菜单"
  | "重新打乱"
  | "历史"
  | "分享"
  | "成绩中心"
  | "实体计时"
  | "复原成功"
  | "本机备份"
  | "操作说明"
  | "";
export default function Variant({ kind, replay }: { kind: Kind; replay?: Drama }) {
  const [{ round, model, sequence, error: loadError }] = useState(() => load(kind, replay));
  const [error, setError] = useState(loadError);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<ReturnType<typeof createView> | null>(null);
  const [panel, setPanel] = useState<Panel>("");
  const [draft, setDraft] = useState("*");
  const [warning, setWarning] = useState("");
  const [keypad, setKeypad] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [, refresh] = useState(0);
  const key = "puzzle." + kind;
  const link = () => playerLink(3, { puzzle: kind, scene: round.scene, action: round.action });
  const persist = () => {
    round.action = sequence.join(" ");
    save(key, round);
    refresh((n) => n + 1);
  };
  function begin(scene: string) {
    try {
      if (scene.trim() === "*") scene = scramble(kind);
      model.setup(parse(kind, scene));
      view.current?.sync();
      round.scene = scene.trim();
      sequence.length = 0;
      round.start = round.end = 0;
      round.free = model.solved;
      persist();
      setPanel("");
      setWarning("");
      setError("");
    } catch (e) {
      setWarning((e as Error).message);
    }
  }
  function play(token: string) {
    if (replay || !view.current) return;
    const time = Date.now();
    if (!round.free && !round.start && !/^[xyz]/.test(token)) round.start = time;
    view.current.turn(token);
    sequence.push(token);
    if (round.start && !round.end && model.solved) {
      round.end = Math.max(round.start + 1, time);
      recordScore({
        puzzle: kind,
        order: 3,
        date: time,
        ms: round.end - round.start,
        scene: round.scene,
        action: sequence.join(" "),
        moves: turns(sequence),
      });
      setPanel("复原成功");
    }
    setNow(time);
    persist();
  }
  function resetView() {
    if (!replay) {
      const steps = homeTurns(kind, sequence);
      for (const t of steps) model.apply(t);
      sequence.push(...steps);
      if (steps.length) persist();
    }
    view.current?.resetView();
  }
  function undo() {
    const last = sequence.pop();
    if (last) {
      view.current?.turn(inverse(last));
      if (!round.end && !turns(sequence)) round.start = 0;
      persist();
    }
  }
  useLayoutEffect(() => {
    document.title = names[kind] + (replay ? "复盘" : "") + " · 魔方栈 Cuber";
    document.documentElement.dataset.theme = read("preferance", { dark: false }).dark ? "dark" : "light";
    const sensitivity = read("preferance", { sensitivity: 50 }).sensitivity;
    const v = createView(
      canvas.current!,
      model,
      round.gold,
      play,
      !!replay,
      Number.isFinite(sensitivity) ? sensitivity : 50,
    );
    view.current = v;
    return () => {
      v.dispose();
      view.current = null;
    };
  }, [model, round.gold, replay]);
  useEffect(() => {
    if (replay || !round.start || round.end) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [replay, round.start, round.end]);
  useEffect(() => {
    if (panel || replay) return;
    function keydown(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
      if (e.key === "Backspace") {
        e.preventDefault();
        undo();
        return;
      }
      if (e.key.length !== 1) return;
      const name = e.key.toUpperCase();
      const m = geometry(kind).moves.find((m) => m.name === name);
      if (m) play(e.shiftKey ? inverse(name) : name);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  function seek(target: number, automatic = false) {
    if (!automatic) setPlaying(false);
    if (target === index + 1) view.current?.turn(sequence[index]);
    else if (target === index - 1) view.current?.turn(inverse(sequence[target]));
    else {
      model.setup([...parse(kind, round.scene), ...sequence.slice(0, target)]);
      view.current?.sync();
    }
    setIndex(target);
  }
  useEffect(() => {
    if (!playing) return;
    if (index === sequence.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => seek(index + 1, true), 500);
    return () => clearTimeout(timer);
  }, [playing, index]);
  const count = turns(sequence);
  const elapsed = round.start ? Math.max(0, (round.end || now) - round.start) : 0;
  const status = (elapsed / 1000).toFixed(1) + " 秒 · " + count + " 步";
  const close = () => setPanel("");
  const buttons = geometry(kind).moves.filter((m) => !m.name.endsWith("w") && !/^[xyz]$/.test(m.name));
  return (
    <main className={"app-shell variant " + kind + " " + (keypad ? "with-keys" : "")}>
      <div className="viewport">
        <canvas ref={canvas} aria-label={names[kind]} data-solved={String(model.solved)} />
      </div>
      <button
        className="score-pill clickable"
        title={replay ? "查看复盘" : "查看成绩"}
        onClick={() => setPanel(replay ? "历史" : "成绩中心")}
      >
        {replay ? "复盘 · " + index + " / " + sequence.length : status}
      </button>
      <button className="tool-launch" onClick={resetView} title="重置视角">
        {names[kind]}
      </button>
      <button
        className="floating-menu"
        title="菜单"
        onClick={() => {
          setPlaying(false);
          setPanel("菜单");
        }}
      >
        <Menu />
      </button>
      <div className="bottom-panel">
        {replay ? (
          <div className="variant-player">
            <div>
              {error || (index ? sequence[index - 1] : "初始局面")}　
              {index === sequence.length && model.solved ? "已复原" : ""}
            </div>
            <input
              aria-label="播放进度"
              type="range"
              min={0}
              max={sequence.length}
              value={index}
              onChange={(e) => seek(+e.target.value)}
            />
            <div className="toolbar">
              <IconButton title="回到开始" disabled={!index} onClick={() => seek(0)}>
                <SkipBack />
              </IconButton>
              <IconButton title="上一步" disabled={!index} onClick={() => seek(index - 1)}>
                <ChevronLeft />
              </IconButton>
              <IconButton
                title={playing ? "暂停" : "播放"}
                disabled={!sequence.length}
                onClick={() => {
                  if (index === sequence.length) seek(0);
                  setPlaying(!playing);
                }}
              >
                {playing ? <Pause /> : <Play />}
              </IconButton>
              <IconButton title="下一步" disabled={index === sequence.length} onClick={() => seek(index + 1)}>
                <ChevronRight />
              </IconButton>
              <IconButton title="跳到结尾" disabled={index === sequence.length} onClick={() => seek(sequence.length)}>
                <SkipForward />
              </IconButton>
            </div>
          </div>
        ) : (
          <>
            <div className="variant-info">
              <button onClick={() => setPanel("操作说明")}>
                {error ||
                  (round.free
                    ? "自由练习"
                    : round.end
                      ? model.solved
                        ? "已完成"
                        : "自由练习"
                      : round.start
                        ? "计时中"
                        : "首步计时")}{" "}
                · 说明
              </button>
              <span>{sequence.slice(-3).join(" ") || "拖色块转层"}</span>
              <button aria-expanded={keypad} onClick={() => setKeypad(!keypad)}>
                {keypad ? "收起" : "转动键"}
              </button>
            </div>
            {keypad && (
              <div className={"variant-keys " + kind}>
                {buttons.map((m) => {
                  const token = reverse ? inverse(m.name) : m.name;
                  return (
                    <button key={m.name} onClick={() => play(token)}>
                      {token}
                    </button>
                  );
                })}
                <button className={reverse ? "selected" : ""} onClick={() => setReverse(!reverse)}>
                  反向
                </button>
              </div>
            )}
            <div className="toolbar primary-toolbar">
              <IconButton
                title="重新打乱"
                onClick={() => {
                  setWarning("");
                  setDraft("*");
                  setPanel("重新打乱");
                }}
              >
                <Shuffle />
              </IconButton>
              <IconButton title="实体计时" onClick={() => setPanel("实体计时")}>
                <TimerIcon />
              </IconButton>
              <IconButton title="成绩中心" onClick={() => setPanel("成绩中心")}>
                <Trophy />
              </IconButton>
              <IconButton title="历史" onClick={() => setPanel("历史")}>
                <History />
              </IconButton>
              <IconButton title="撤销" disabled={!sequence.length} onClick={undo}>
                <RotateCcw />
              </IconButton>
              <IconButton title="分享" onClick={() => setPanel("分享")}>
                <Share2 />
              </IconButton>
            </div>
          </>
        )}
      </div>
      <Modal
        open={!!panel}
        title={
          panel === "菜单" ? "Cuber 控制台" : panel === "历史" ? "历史记录" : panel === "分享" ? "分享链接" : panel
        }
        onClose={close}
      >
        {panel === "菜单" && (
          <>
            <nav className="mode-nav">
              {(["playground", "helper", "algs", "director"] as const).map((m) => (
                <button key={m} onClick={() => openMode(m)}>
                  {modeLabels[m]}
                </button>
              ))}
            </nav>
            <div className="button-grid">
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button key={n} onClick={() => choose(n)}>
                  {n} 阶
                </button>
              ))}
            </div>
            <Picker current={kind} />
            <div className="modal-actions">
              {kind === "mirror" && !replay && (
                <button
                  onClick={() => {
                    round.gold = !round.gold;
                    persist();
                  }}
                >
                  {round.gold ? "换成银色" : "换成金色"}
                </button>
              )}
              <button onClick={() => setPanel("操作说明")}>操作说明</button>
              <button onClick={() => setPanel("本机备份")}>本机备份</button>
            </div>
          </>
        )}
        {panel === "操作说明" && (
          <>
            <p>
              {names[kind]} · {notation[kind]}
            </p>
            <p>
              以初始视角为准，从转轴外侧看，默认顺时针，带 ′
              表示逆时针。拖空白处整转。左右拖绕竖轴，上下拖按起点在左侧或右侧选择另一根轴。松手自动对齐，点魔方名称恢复初始朝向。
            </p>
            <p>拖色块转层，也可点转动键操作。键盘字母对应同名大写动作，按住 Shift 反向，退格撤销。</p>
            <p>
              点打乱后首步开始计时，复原自动记录成绩。自由练习和撤销不生成成绩，全部撤销后重新计时。进入历史可回看动作或同局再练。
            </p>
          </>
        )}
        {panel === "本机备份" && <Backup />}
        {panel === "重新打乱" && (
          <>
            <label>
              输入 * 随机打乱，或指定公式
              <textarea
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setWarning("");
                }}
              />
            </label>
            <p>{notation[kind]}</p>
            {warning && <p role="alert">{warning}</p>}
            <div className="modal-actions">
              <button onClick={() => begin("")}>恢复初始</button>
              <button onClick={close}>取消</button>
              <button className="selected" onClick={() => begin(draft)}>
                确定
              </button>
            </div>
          </>
        )}
        {panel === "实体计时" && <Timer puzzle={kind} order={3} scramble={() => scramble(kind)} />}
        {panel === "成绩中心" && <Scores puzzle={kind} order={3} retry={begin} />}
        {panel === "历史" && (
          <>
            <label>
              打乱
              <textarea readOnly value={round.scene} />
            </label>
            <label>
              转动
              <textarea readOnly value={round.action} />
            </label>
            {!replay && (
              <div className="modal-actions">
                <button onClick={() => begin(round.scene)}>同局重练</button>
                <button onClick={() => window.open(link())}>复盘</button>
              </div>
            )}
          </>
        )}
        {panel === "分享" && (
          <>
            <textarea readOnly value={link()} />
            <div className="modal-actions">
              <button onClick={() => navigator.clipboard?.writeText(link())}>复制</button>
              <button onClick={() => window.open(link())}>打开</button>
            </div>
          </>
        )}
        {panel === "复原成功" && (
          <>
            <p>{status}　已保存到成绩中心</p>
            <div className="modal-actions">
              <button onClick={close}>知道了</button>
              <button onClick={() => window.open(link())}>复盘</button>
              <button className="selected" onClick={() => begin("*")}>
                下一局
              </button>
            </div>
          </>
        )}
      </Modal>
    </main>
  );
}
