import { Startup } from "./Startup";
import { isKind, Kind } from "./puzzles/model";
import { read } from "./session";
import { TwistNode } from "./cuber/twister";
import Cube from "./cuber/cube";
import { cueAt } from "./Lesson";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Code2, LayoutGrid, Pencil, Star } from "lucide-react";
import { readReplay, playerLink, save, toEditor } from "./session";
import { applyStickers } from "./FaceNet";
import CubeGroup from "./cuber/group";
import {
  PlaybarHandle,
  SceneShell,
  Modal,
  IconButton,
  Playbar,
  useAppContext,
  openMode,
  readMode,
  modeLabels,
} from "./Shell";
import { CaseBrowser, CaseDiagram, savedCase, stageOf, useStudy } from "./Cfop";

const Playground = React.lazy(() => import("./Playground"));
const Helper = React.lazy(() => import("./Helper"));

function Player() {
  const ctx = useAppContext();
  const [open, setOpen] = useState(false);
  const bar = useRef<PlaybarHandle>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [repeat, setRepeat] = useState(false);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState<number>();
  const [warning, setWarning] = useState("");
  const [stepLink, setStepLink] = useState("");
  const loopTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    CubeGroup.frames = Math.max(1, Math.round(ctx.preferance.frames / speed));
    return () => {
      CubeGroup.frames = ctx.preferance.frames;
    };
  }, [speed, ctx]);
  useEffect(() => () => window.clearTimeout(loopTimer.current), [repeat]);
  const replay = useMemo(() => readReplay(new URLSearchParams(location.search).get("data")), []);
  useEffect(() => {
    if (!replay) return;
    ctx.world.order = replay.order;
    applyStickers(ctx.world, replay.drama.stickers);
    const step = Number(new URLSearchParams(location.search).get("step"));
    bar.current?.seek(Number.isInteger(step) ? step : 0);
  }, [ctx.world, replay]);
  const moves = useMemo(() => new TwistNode(replay?.drama.action || "").parse(), [replay]);
  if (!replay) return <Fallback title="播放链接不完整" message="请重新复制完整的分享链接。" />;
  const { scene, action } = replay.drama;
  const stop = end ?? moves.length;
  function practice() {
    const cube = ctx.world.cube;
    cube.twister.finish();
    const history = cube.history;
    const source = replay!.drama.stickers
      ? moves
          .slice(stepIndex)
          .reverse()
          .filter((m) => ![".", "~", ";"].includes(m.sign))
          .map((m) => m.sign + (m.times === 1 ? "" : m.times) + (m.reverse ? "" : "'"))
          .join(" ")
      : history.init + "\n" + history.exp;
    const check = new Cube(cube.order);
    check.twister.setup(source);
    if (check.serialize() !== cube.serialize()) return setWarning("无法准确重建这个局面，请选择其他步骤。");
    if (check.complete) return setWarning("当前已复原，请选择尚未复原的步骤。");
    if (!confirm("从当前局面开始练习？这会替换未完成的练习，保留历史成绩。")) return;
    const url = new URL(location.href);
    try {
      sessionStorage.setItem("cuber.takeover", JSON.stringify({ source, order: cube.order }));
    } catch {
      return setWarning("当前浏览器无法暂存局面。");
    }
    url.search = "?mode=playground&practice=1";
    location.assign(url.href);
  }
  return (
    <SceneShell ctx={ctx} mode="player" cue={cueAt(replay.drama.cues || [], stepIndex)} viewportHeight={156} lockOrder>
      <button
        className="score-pill clickable"
        onClick={() => {
          if (bar.current?.playing) bar.current.toggle();
          setRepeat(false);
          setWarning("");
          setOpen(true);
        }}
      >
        <Code2 />
        脚本
      </button>
      <div className="bottom-panel">
        <div className="helper-tools">
          <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 0.75, 1, 1.5, 2].map((n) => (
              <option value={n} key={n}>
                {n}×
              </option>
            ))}
          </select>
          <button className={repeat ? "selected" : ""} aria-pressed={repeat} onClick={() => setRepeat(!repeat)}>
            循环
          </button>
          <button
            onClick={() => {
              const url = new URL(location.href);
              url.searchParams.set("step", String(bar.current?.progress || 0));
              setStepLink(url.href);
            }}
          >
            分享当前步骤
          </button>
        </div>
        <Playbar
          ref={bar}
          rangeStart={repeat ? start : 0}
          rangeEnd={repeat ? stop : undefined}
          onProgress={setStepIndex}
          ctx={ctx}
          scene={scene}
          action={action}
          onSettled={() => {
            if (repeat)
              loopTimer.current = window.setTimeout(() => {
                if (!bar.current?.playing) bar.current?.toggle();
              }, 500);
          }}
        />
      </div>
      <Modal title="分享当前步骤" open={!!stepLink} onClose={() => setStepLink("")}>
        <textarea readOnly value={stepLink} />
        <div className="modal-actions">
          <button onClick={() => navigator.clipboard?.writeText(stepLink)}>复制</button>
        </div>
      </Modal>
      <Modal title="播放脚本" open={open} onClose={() => setOpen(false)}>
        <label>
          场景
          <textarea readOnly value={scene} />
        </label>
        <label>
          动作
          <textarea readOnly value={action} />
        </label>
        <div className="modal-actions">
          <button onClick={practice}>从这一步接手练习</button>
          <button onClick={() => toEditor(location.href)}>制作动画</button>
        </div>
        {warning && <p role="status">{warning}</p>}
        {moves.length > 0 && (
          <div className="helper-tools">
            <label>
              起点
              <input
                type="number"
                min={1}
                max={stop}
                value={start + 1}
                onChange={(e) => setStart(Math.min(stop - 1, Math.max(0, Math.floor(+e.target.value) - 1)))}
              />
            </label>
            <label>
              终点
              <input
                type="number"
                min={start + 1}
                max={moves.length}
                value={stop}
                onChange={(e) => setEnd(Math.min(moves.length, Math.max(start + 1, Math.floor(+e.target.value))))}
              />
            </label>
            <button
              onClick={() => {
                bar.current?.seek(start);
                setRepeat(true);
                setOpen(false);
                requestAnimationFrame(() => bar.current?.toggle());
              }}
            >
              循环选段
            </button>
          </div>
        )}
      </Modal>
    </SceneShell>
  );
}

function Algs() {
  const ctx = useAppContext();
  const [current, setCurrent] = useState(savedCase);
  const stage = stageOf(current);
  const [list, setList] = useState(false);
  const study = useStudy(current, select);
  const action = study.formula(current);
  const [draft, setDraft] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const [panelHeight, setPanelHeight] = useState(232);
  useEffect(() => {
    const element = panel.current!;
    const resize = () => setPanelHeight(document.documentElement.clientHeight - element.getBoundingClientRect().top);
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);
  function select(item: typeof current) {
    setCurrent(item);
    const url = new URL(location.href);
    url.searchParams.set("case", item.name);
    window.history.replaceState(null, "", url);
    save("cfop.case", item.name);
    setList(false);
  }
  const adjacent = (delta: number) => {
    const cases = stage.cases;
    select(cases[(cases.indexOf(current) + delta + cases.length) % cases.length]);
  };
  useEffect(() => {
    ctx.world.cube.strip(stage.strip);
  }, [ctx.world, stage]);
  return (
    <SceneShell ctx={ctx} mode="algs" viewportHeight={panelHeight} lockOrder>
      {!study.active && (
        <div className="case-nav">
          <button className="open-cases" onClick={() => setList(true)}>
            <LayoutGrid size={18} />
            公式库
          </button>
          <IconButton title="上一张" onClick={() => adjacent(-1)}>
            <ChevronLeft />
          </IconButton>
          <strong>{current.name}</strong>
          <IconButton title="下一张" onClick={() => adjacent(1)}>
            <ChevronRight />
          </IconButton>
        </div>
      )}
      <Modal title="专项训练" open={study.setup} onClose={study.close}>
        {study.menu}
      </Modal>
      <div ref={panel} className="bottom-panel case-player">
        {study.controls}
        {study.hidden && <div className="study-prompt">{study.prompt}</div>}
        <div hidden={study.hidden}>
          <Playbar
            key={current.name + String(study.hidden)}
            ctx={ctx}
            scene="x2^"
            action={study.active ? current.origin : action}
            moveHeader={
              <>
                {(study.active || action === current.origin) && <CaseDiagram item={current} />}
                <strong>
                  {study.active
                    ? current.name + " · " + ((study.info.recognitionMs || 0) / 1000).toFixed(1) + "秒"
                    : action === current.origin
                      ? current.category
                      : "个人公式"}
                </strong>
                {!study.active && (
                  <>
                    <IconButton
                      title="编辑公式"
                      onClick={() => {
                        setNote(study.info.note || "");
                        setDraft(action);
                      }}
                    >
                      <Pencil />
                    </IconButton>
                    <IconButton title={study.info.star ? "取消收藏" : "收藏"} onClick={study.toggle}>
                      <Star fill={study.info.star ? "currentColor" : "none"} />
                    </IconButton>
                    <button className="train-btn" onClick={study.open}>
                      训练
                    </button>
                  </>
                )}
              </>
            }
          />
        </div>
      </div>
      <Modal title="编辑公式" open={draft !== null} onClose={() => setDraft(null)} className="case-editor">
        <textarea
          autoFocus
          aria-label="编辑公式"
          value={draft ?? ""}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
        />
        <label>
          个人备注
          <input type="text" maxLength={100} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="modal-actions">
          <button onClick={() => toEditor(playerLink(3, { scene: "x2^", action: draft || action }))}>制作动画</button>
          <button onClick={() => setDraft(current.origin)}>恢复默认</button>
          <button
            className="selected"
            disabled={!draft?.trim()}
            onClick={() => {
              study.change(draft!.trim().replace(/[’′]/g, "'"), note.trim());
              setDraft(null);
            }}
          >
            应用
          </button>
        </div>
      </Modal>
      <Modal
        title="CFOP 公式库"
        open={list}
        onClose={() => setList(false)}
        className="alg-modal"
        backdropClassName="case-backdrop"
      >
        <CaseBrowser current={current} onSelect={select} />
      </Modal>
    </SceneShell>
  );
}

const Director = React.lazy(() => import("./Director"));

const Variant = React.lazy(() => import("./puzzles/Variant"));
function App() {
  const mode = readMode();
  document.title = modeLabels[mode] + " · 魔方栈 Cuber";
  if (mode === "helper") return <Helper />;
  if (mode === "algs") return <Algs />;
  if (mode === "director") return <Director />;
  const query = new URLSearchParams(location.search);
  if (mode === "player") {
    const data = readReplay(query.get("data"))?.drama;
    if (isKind(data?.puzzle)) return <Variant kind={data.puzzle} replay={data} />;
    return <Player />;
  }
  const kind = query.get("puzzle") ?? read<{ kind?: Kind }>("puzzle.active", {}).kind;
  if (isKind(kind) && !query.has("practice") && !query.has("order")) return <Variant kind={kind} />;

  return <Playground />;
}

function Fallback({ title, message }: { title: string; message: string }) {
  const [item, choose] = useState(savedCase);
  const [browse, setBrowse] = useState(false);
  return (
    <main className="document-shell cfop">
      <section className="recovery">
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="modal-actions">
          <button onClick={() => location.reload()}>重试</button>
          <button onClick={() => openMode("playground")}>返回练习</button>
          <button onClick={() => openMode("help")}>帮助</button>
          <button onClick={() => setBrowse(true)}>公式库</button>
        </div>
        <CaseDiagram item={item} />
        <p>
          {item.name}　{item.origin}
        </p>
        <Modal
          title="CFOP 公式库"
          className="alg-modal"
          backdropClassName="case-backdrop"
          open={browse}
          onClose={() => setBrowse(false)}
        >
          <CaseBrowser
            current={item}
            onSelect={(i) => {
              choose(i);
              setBrowse(false);
            }}
          />
        </Modal>
      </section>
    </main>
  );
}
class AppBoundary extends React.Component<React.PropsWithChildren> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Fallback
        title="暂时无法载入魔方"
        message="请确认浏览器支持 WebGL 并开启硬件加速。你仍可浏览二维公式卡和帮助。"
      />
    ) : (
      this.props.children
    );
  }
}
window.addEventListener("storage-unavailable", () => {
  if (document.querySelector(".save-error")) return;
  const alert = document.createElement("div");
  alert.className = "save-error";
  alert.setAttribute("role", "alert");
  alert.textContent = "本地保存失败，请检查浏览器存储空间。";
  document.body.append(alert);
  setTimeout(() => alert.remove(), 5000);
});
export default function Site() {
  return (
    <AppBoundary>
      <React.Suspense fallback={<Startup />}>
        <App />
      </React.Suspense>
    </AppBoundary>
  );
}
