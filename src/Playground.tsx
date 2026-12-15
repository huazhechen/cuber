import { Goal, phase } from "./training";
import { lazy, Suspense } from "react";
const LocalTools = lazy(() => import("./LocalTools"));
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { History, RotateCcw, Share2, Shuffle, Trophy, Timer as TimerIcon, X } from "lucide-react";
import { TwistAction, TwistNode } from "./cuber/twister";
import Rubic from "./vue/Playground/rubic";
import { playerLink, read, save, toEditor } from "./session";
import { Timer } from "./Timer";
import { Scores, recordScore } from "./Scores";
import { SceneShell, Modal, IconButton, useAppContext, openMode } from "./Shell";

class PlaygroundData {
  private values = {
    version: "0.5",
    order: 3,
    scrambler: "*",
    history: "",
    scene: "*",
    start: 0,
    now: 0,
    complete: false,
    raw: [] as string[],
    ticks: [] as number[],
    goal: undefined as Goal | undefined,
    base: "U",
  };
  constructor() {
    const data = read("playground", this.values);
    if (
      data.version === this.values.version &&
      Number.isInteger(data.order) &&
      data.order >= 2 &&
      data.order <= 10 &&
      [data.scene, data.scrambler, data.history].every((v) => typeof v === "string")
    ) {
      this.values = { ...this.values, ...data };
      if (!Array.isArray(data.ticks) || !data.ticks.every(Number.isFinite)) this.values.ticks = [];
      if (!Array.isArray(data.raw) || !data.raw.every((v) => typeof v === "string"))
        this.values.raw = data.history.split(" ").filter(Boolean);
    }
  }
  save() {
    save("playground", this.values);
  }
  get raw() {
    return this.values.raw;
  }
  get ticks() {
    return this.values.ticks;
  }
  get goal() {
    return this.values.goal;
  }
  set goal(value) {
    this.values.goal = value;
  }
  get base() {
    return this.values.base;
  }
  set base(value) {
    this.values.base = value;
  }
  get moves() {
    return this.values.raw.filter((a) => !/^([xyz])/.test(a)).length;
  }
  get order() {
    return this.values.order;
  }
  set order(v) {
    this.values.order = v;
  }
  get scrambler() {
    return this.values.scrambler;
  }
  set scrambler(v) {
    this.values.scrambler = v;
  }
  get history() {
    return this.values.history;
  }
  set history(v) {
    this.values.history = v;
  }
  get scene() {
    return this.values.scene;
  }
  set scene(v) {
    this.values.scene = v;
  }
  get start() {
    return this.values.start;
  }
  set start(v) {
    this.values.start = v;
  }
  get now() {
    return this.values.now;
  }
  set now(v) {
    this.values.now = v;
  }
  get complete() {
    return this.values.complete;
  }
  set complete(v) {
    this.values.complete = v;
  }
}

function formatScore(start: number, now: number, moves: number): string {
  let diff = now - start;
  const minute = Math.floor(diff / 60000);
  diff %= 60000;
  const second = Math.floor(diff / 1000);
  const ms = Math.floor((diff % 1000) / 100);
  return `${minute ? `${String(minute).padStart(2, "0")}:` : ""}${String(second).padStart(2, "0")}.${ms} 秒 · ${moves} 步`;
}

function useKeyboard(callback: (exp: string) => void) {
  const handler = useRef(callback);
  handler.current = callback;
  const [prefix, setPrefix] = useState("");
  useEffect(() => {
    let width = 2;
    const keymap: Record<number, string> = {
      73: "R",
      75: "R'",
      87: "B",
      79: "B'",
      83: "D",
      76: "D'",
      68: "L",
      69: "L'",
      74: "U",
      70: "U'",
      72: "F",
      71: "F'",
      186: "y",
      59: "y",
      65: "y'",
      85: "r",
      82: "l'",
      77: "r'",
      86: "l",
      84: "x",
      89: "x",
      78: "x'",
      66: "x'",
      190: "M'",
      88: "M'",
      53: "M",
      54: "M",
      80: "z",
      81: "z'",
      90: "d",
      191: "d'",
      67: "u'",
      188: "u",
      37: "U",
      38: "R",
      39: "U'",
      40: "R'",
    };
    const keydown = (event: KeyboardEvent) => {
      if (
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        document.querySelector('[role="dialog"]') ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.closest("input,textarea,select")))
      )
        return;
      const id = event.keyCode || event.which;
      if (id === 51 || id === 55) {
        width = Math.max(2, width - 1);
        setPrefix(String(width));
      } else if (id === 52 || id === 56) {
        width += 1;
        setPrefix(String(width));
      }
      if (id === 8) handler.current("^");
      const key = keymap[id];
      if (key) {
        handler.current(width !== 2 && "lrfbdu".includes(key[0]) ? `${width}${key}` : key);
        width = 2;
        setPrefix("");
      }
    };
    document.addEventListener("keydown", keydown, false);
    return () => document.removeEventListener("keydown", keydown);
  }, []);
  return prefix;
}

export default function Playground() {
  const ctx = useAppContext();
  const data = useMemo(() => new PlaygroundData(), []);
  const [, force] = useState(0);
  const [scrambleOpen, setScrambleOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [link, setLink] = useState("");
  const [done, setDone] = useState(false);

  const [draft, setDraft] = useState("");
  const [tools, setTools] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [scores, setScores] = useState(false);
  const [intro, setIntro] = useState(() => !read("onboarded", false));
  const loading = useRef(false);
  const sync = useCallback(() => {
    if (loading.current) return;
    const cube = ctx.world.cube;
    data.scene = cube.history.init;
    data.history = cube.history.exp.trim();
    const target = data.goal === "Cross" ? 1 : data.goal === "F2L" ? 2 : 0;
    if (!data.complete && data.start && (target ? phase(cube.serialize(), data.base) >= target : cube.complete)) {
      data.complete = true;
      data.now = Date.now();
      recordScore({
        order: data.order,
        date: data.now,
        scene: data.scene,
        action: data.raw.join(" "),
        ms: data.now - data.start,
        moves: data.moves,
        ticks: data.ticks,
        goal: data.goal,
        base: data.base,
      });
      setDone(true);
    }
    data.save();
    force((i) => i + 1);
  }, [ctx.world, data]);

  const load = useCallback(
    (scene?: string, goal?: Goal) => {
      loading.current = true;
      ctx.world.order = data.order;
      const cube = ctx.world.cube;
      const reset = scene !== undefined || data.scene === "*";
      const source = scene ?? (reset ? data.scrambler : data.scene);
      if (source === "*") cube.twister.twist(new TwistAction("*"), true, true);
      else cube.twister.setup(source);
      if (reset) {
        data.goal = goal;
        data.ticks.length = 0;
        data.raw.length = 0;
        data.start = data.now = 0;
        data.complete = cube.complete;
      } else {
        for (const action of new TwistNode(data.history).parse()) cube.twister.twist(action, true, true);
      }
      cube.onMove = (action) => {
        if (loading.current || data.complete) return;
        data.raw.push(action.value);
        if (!data.start && !/^[xyz]$/.test(action.sign)) data.start = data.now = Date.now();
        data.ticks.push(data.start ? Date.now() - data.start : 0);
      };
      loading.current = false;
      sync();
    },
    [ctx.world, data, sync],
  );

  useEffect(() => {
    const url = new URL(location.href);
    let source = "",
      order = 0;
    const chosen = Number(url.searchParams.get("order"));
    if (Number.isInteger(chosen) && chosen >= 2 && chosen <= 10) {
      if (chosen !== data.order) {
        order = chosen;
        source = "*";
      }
      url.search = "?mode=playground";
      window.history.replaceState(null, "", url);
    }
    if (url.searchParams.has("practice")) {
      try {
        const item = JSON.parse(sessionStorage.getItem("cuber.takeover") || "{}");
        sessionStorage.removeItem("cuber.takeover");
        if (typeof item.source === "string") {
          source = item.source;
          order = item.order;
        }
      } catch {
        /* Keep the previous practice when storage is unavailable. */
      }
    }
    if (source && Number.isInteger(order) && order >= 2 && order <= 10) {
      url.search = "?mode=playground";
      window.history.replaceState(null, "", url);
      data.order = order;
      load(source);
    } else load();
    ctx.world.callbacks.push(sync);
    const timer = window.setInterval(() => {
      if (!data.complete && data.start) {
        data.now = Date.now();
        force((i) => i + 1);
      }
    }, 100);
    return () => {
      clearInterval(timer);
      ctx.world.cube.onMove = undefined;
      ctx.world.callbacks = ctx.world.callbacks.filter((item) => item !== sync);
    };
  }, [ctx.world, data, load, sync]);

  const prefix = useKeyboard((exp) => {
    if (exp === "^") ctx.world.cube.twister.undo();
    else ctx.world.cube.twister.twist(new TwistAction(exp), false, true);
  });

  const share = () => {
    setLink(playerLink(data.order, { scene: data.scene, action: data.history }));
    setShareOpen(true);
  };

  return (
    <SceneShell
      ctx={ctx}
      mode="playground"
      viewportHeight={100}
      onOrder={() => {
        data.order = ctx.world.order;
        data.save();
        load(data.scrambler);
      }}
    >
      <button className="tool-launch" onClick={() => setTools(true)}>
        训练中心
      </button>
      {data.goal && (
        <div className="goal-tag">
          {data.goal === "每日挑战" ? data.goal : (data.base === "U" ? "白底 " : "黄底 ") + data.goal}
          {data.complete ? " · 已完成" : ""}
        </div>
      )}
      <Modal title="训练中心" open={tools} onClose={() => setTools(false)}>
        <Suspense fallback={<p>加载中…</p>}>
          <LocalTools
            order={data.order}
            scramble={() => ctx.world.cube.twister.scrambler()}
            start={(goal, scene, base) => {
              setTools(false);
              data.order = 3;
              data.base = base;
              load(scene, goal);
              ctx.preferance.refresh();
            }}
          />
        </Suspense>
      </Modal>
      <button className="score-pill clickable" title="查看成绩" onClick={() => setScores(true)}>
        {formatScore(data.start, data.now, data.complete && !data.start ? ctx.world.cube.history.moves : data.moves)}
      </button>
      {intro && (
        <div className="intro">
          <span>拖贴纸转层 · 拖空白转视角</span>
          <button onClick={() => openMode("helper")}>求解</button>
          <button onClick={() => openMode("algs")}>学公式</button>
          <IconButton
            title="知道了"
            onClick={() => {
              setIntro(false);
              save("onboarded", true);
            }}
          >
            <X />
          </IconButton>
        </div>
      )}
      <Modal title="实体计时" open={timerOpen} onClose={() => setTimerOpen(false)}>
        <Timer order={data.order} scramble={() => ctx.world.cube.twister.scrambler()} />
      </Modal>
      <Modal title="成绩中心" open={scores} onClose={() => setScores(false)}>
        <Scores
          order={data.order}
          retry={(scene, goal, base) => {
            setScores(false);
            data.base = base || "U";
            load(scene, goal);
          }}
        />
      </Modal>
      {prefix && <div className="key-pill">{prefix}</div>}
      <div className="bottom-panel">
        <div className="toolbar primary-toolbar">
          <IconButton
            title="重新打乱"
            onClick={() => {
              setDraft(data.scrambler);
              setScrambleOpen(true);
            }}
          >
            <Shuffle />
          </IconButton>
          <IconButton title="实体计时" onClick={() => setTimerOpen(true)}>
            <TimerIcon />
          </IconButton>
          <IconButton title="成绩中心" onClick={() => setScores(true)}>
            <Trophy />
          </IconButton>
          <IconButton title="历史" onClick={() => setHistoryOpen(true)}>
            <History />
          </IconButton>
          <IconButton
            title="撤销"
            disabled={ctx.world.cube.history.length === 0}
            onClick={() => ctx.world.cube.twister.undo()}
          >
            <RotateCcw />
          </IconButton>
          <IconButton title="分享" onClick={share}>
            <Share2 />
          </IconButton>
        </div>
      </div>
      <Modal title="重新打乱" open={scrambleOpen} onClose={() => setScrambleOpen(false)}>
        <label>
          输入 * 随机打乱，或指定公式
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <div className="modal-actions">
          <button onClick={() => setScrambleOpen(false)}>取消</button>
          <button
            className="danger"
            onClick={() => {
              setScrambleOpen(false);
              data.scrambler = draft.trim();
              load(data.scrambler);
            }}
          >
            确定
          </button>
        </div>
      </Modal>
      <Modal title="历史记录" open={historyOpen} onClose={() => setHistoryOpen(false)}>
        <label>
          打乱
          <textarea readOnly value={data.scene} />
        </label>
        <label>
          复原
          <textarea readOnly value={data.history} />
        </label>
        <div className="modal-actions">
          <button
            disabled={ctx.world.order > 3}
            onClick={() => {
              data.history = Rubic.adjust(data.history);
              data.save();
              load();
            }}
          >
            整理
          </button>
          <button
            disabled={ctx.world.order > 3}
            onClick={() => {
              const ret = Rubic.niss(data.scene, data.history);
              data.scene = ret.scene;
              data.history = ret.history;
              data.ticks.length = 0;
              data.raw.splice(0, data.raw.length, ...ret.history.split(" ").filter(Boolean));
              data.save();
              load();
            }}
          >
            NISS
          </button>
          <button onClick={() => toEditor(playerLink(data.order, { scene: data.scene, action: data.history }))}>
            制作动画
          </button>
          <button onClick={share}>分享</button>
        </div>
      </Modal>
      <Modal title="分享链接" open={shareOpen} onClose={() => setShareOpen(false)}>
        <textarea readOnly value={link} />
        <div className="modal-actions">
          <button onClick={() => navigator.clipboard?.writeText(link)}>复制</button>
          <button onClick={() => window.open(link)}>打开</button>
        </div>
      </Modal>
      <Modal title={data.goal ? "训练完成" : "复原成功"} open={done} onClose={() => setDone(false)}>
        <p>{formatScore(data.start, data.now, data.moves)}　已保存到成绩中心</p>
        <div className="modal-actions">
          <button onClick={() => setDone(false)}>知道了</button>
          <button
            onClick={() => {
              setDone(false);
              setLink(playerLink(data.order, { scene: data.scene, action: data.raw.join(" ") }));
              setShareOpen(true);
            }}
          >
            复盘
          </button>
        </div>
      </Modal>
    </SceneShell>
  );
}
