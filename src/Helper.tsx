import type { Lesson } from "./solver/layers";
import SolverWorker from "./solver/worker?worker&inline";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { COLORS, FACE } from "./cuber/define";
import { StickerMap, playerLink, read, save, toEditor } from "./session";
import { FaceNet, faces, fromFacelets, stickersFor } from "./FaceNet";
import { SceneShell, Modal, useAppContext } from "./Shell";

const colorNames: Record<string, string> = { R: "红", F: "绿", D: "黄", L: "橙", B: "蓝", U: "白" };
const solveErrors: Record<string, string> = {
  "invalid cube": "请核对六个中心色及相邻色块的排列。",
  "missing edges": "存在重复或缺失的棱块，请检查每条棱的两种颜色。",
  "fliped edges": "棱块方向异常，请核对是否有棱块的两色填反。",
  "missing corners": "存在重复或缺失的角块，请核对角块的三种颜色。",
  "twisted corner": "角块方向异常，请核对角块的颜色顺序。",
  "parity error": "棱块与角块排列不匹配，请检查是否交换了两个块。",
};

const Scan = React.lazy(() => import("./Scan"));
export default function Helper() {
  const ctx = useAppContext();
  const { cube, controller } = ctx.world;
  const [color, setColor] = useState("R");
  const [scanning, setScanning] = useState(false);
  const [net, setNet] = useState(false);
  const [history, setHistory] = useState(() => [stickersFor(read("helper-stickers", {}))]);
  const stickers = history[history.length - 1];
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [result, setResult] = useState<{ message?: string; link?: string; action?: string } | null>(null);
  const worker = useRef<Worker | null>(null);
  const update = useCallback((map: StickerMap) => {
    setHistory((prev) => [...prev.slice(-100), map]);
  }, []);
  const paint = useCallback(
    (face: string, i: number) => {
      if (stickers[face]?.[i] !== color) update({ ...stickers, [face]: { ...stickers[face], [i]: color } });
    },
    [color, stickers, update],
  );
  useEffect(() => {
    save("helper-stickers", stickers);
    for (const [face, , indices] of faces) for (const i of indices) cube.stick(i, FACE[face], stickers[face]![i]);
    const tap = (index: number, face: FACE | null) => {
      if (face === null || index < 0) return;
      const part = cube.cubelets[index];
      paint(FACE[part.getFace(face)], part.initial);
    };
    controller.taps.push(tap);
    return () => {
      controller.taps = controller.taps.filter((t) => t !== tap);
    };
  }, [cube, controller, stickers, paint]);
  useEffect(() => {
    // Wait until the last tween has left its update loop before resetting geometry.
    const settled = () =>
      queueMicrotask(() => {
        if (!cube.history.length || Array.from(cube.locks.values()).some((lock) => lock.size)) return;
        const next = fromFacelets(cube.serialize());
        cube.history.clear();
        cube.reset();
        update(next);
      });
    cube.callbacks.push(settled);
    return () => {
      cube.callbacks = cube.callbacks.filter((callback) => callback !== settled);
      worker.current?.terminate();
    };
  }, [cube, update]);
  const colors = Object.keys(colorNames);
  const cells = Object.values(stickers).reduce<string[]>((acc, group) => acc.concat(Object.values(group!)), []);
  const counts = colors.map((c) => cells.filter((v) => v === c).length);
  const missing = cells.filter((c) => c === "Gray").length;
  const solve = (layered = false) => {
    setLessons([]);
    if (missing) return setResult({ message: "还需填写 " + missing + " 格。可切换到展开图检查背面。" });
    if (counts.some((n) => n !== 9))
      return setResult({
        message:
          "每种颜色应为 9 格，请检查 " +
          colors
            .map((c, i) => (counts[i] === 9 ? "" : colorNames[c] + counts[i] + " 格"))
            .filter(Boolean)
            .join("、"),
      });
    const state = cube.serialize();
    if (new Set([4, 13, 22, 31, 40, 49].map((i) => state[i])).size !== 6)
      return setResult({ message: "六个中心格需互不相同。" });
    if (state.match(/.{9}/g)?.every((face) => new Set(face).size === 1)) return setResult({ message: "魔方已还原。" });
    setResult({ message: "正在计算解法…" });
    const scene = cube.history.exp;
    const fail = () => {
      worker.current?.terminate();
      worker.current = null;
      setResult({ message: "求解未完成，请重试。" });
    };
    try {
      const engine = (worker.current ??= new SolverWorker());
      engine.onerror = fail;
      engine.onmessage = ({ data }: MessageEvent<string | Lesson[]>) => {
        if (Array.isArray(data)) {
          let offset = 0;
          const cues = data.map((lesson) => {
            const from = offset === 0 ? 0 : offset + 1;
            offset += lesson.action.split(" ").length;
            return { from, to: offset, text: lesson.title + "\n" + lesson.hint };
          });
          const action = data.map((l) => l.action).join(" ");
          setLessons(data);
          setResult({ action, link: playerLink(3, { scene, action, stickers, cues }) });
          return;
        }
        if (data.startsWith("error: "))
          return setResult({ message: solveErrors[data.slice(7)] || "未找到解法，请检查录入。" });
        setResult({ action: data, link: playerLink(3, { scene, action: data, stickers }) });
      };
      engine.postMessage(layered ? { state } : state);
    } catch {
      fail();
    }
  };
  return (
    <SceneShell ctx={ctx} mode="helper" viewportHeight={236} lockOrder>
      {net && (
        <div className="net-wrap">
          <FaceNet map={stickers} paint={paint} />
        </div>
      )}
      <div className="bottom-panel tall">
        <div className="helper-tools">
          <button onClick={() => setNet(!net)}>{net ? "立体图" : "展开图"}</button>
          <button onClick={() => setScanning(true)}>拍照</button>
          <span>已填 {54 - missing} / 54</span>
          <button disabled={history.length < 2} onClick={() => setHistory(history.slice(0, -1))}>
            撤销
          </button>
        </div>
        <div className="color-grid">
          {colors.map((item, i) => (
            <button
              key={item}
              aria-label={colorNames[item] + "色 " + counts[i] + " 格"}
              aria-pressed={color === item}
              style={{ background: COLORS[item] }}
              onClick={() => setColor(item)}
            >
              <span>
                {color === item && <Check size={15} />}
                {counts[i]} / 9
              </span>
            </button>
          ))}
          <button onClick={() => solve()}>
            <Sparkles />
            求解
          </button>
          <button
            onClick={() => {
              cube.twister.setup("");
              update(stickersFor({}, true));
            }}
          >
            <RefreshCw />
            重置
          </button>
          <button
            className="danger"
            onClick={() => {
              cube.twister.setup("");
              update(stickersFor({}));
            }}
          >
            <Trash2 />
            清空
          </button>
        </div>
      </div>
      <Modal title="照片识色 · 试用" open={scanning} onClose={() => setScanning(false)}>
        <React.Suspense fallback={<p>正在加载…</p>}>
          <Scan
            apply={(face, cells) => {
              update({ ...stickers, [face]: cells });
              setNet(true);
              setScanning(false);
            }}
          />
        </React.Suspense>
      </Modal>
      <Modal
        title="解法"
        open={!!result}
        onClose={() => {
          if (result?.message === "正在计算解法…") {
            worker.current?.terminate();
            worker.current = null;
          }
          setResult(null);
        }}
      >
        {result?.message ? (
          <p role="status">{result.message}</p>
        ) : (
          <>
            {lessons.length > 0 ? (
              <ol className="lessons">
                {lessons.map((lesson, index) => (
                  <li key={index}>
                    <b>{lesson.title}</b>
                    <p>{lesson.hint}</p>
                    <code>{lesson.action}</code>
                  </li>
                ))}
              </ol>
            ) : (
              <textarea readOnly value={result?.action} />
            )}
            <div className="modal-actions">
              <button onClick={() => solve(!lessons.length)}>{lessons.length ? "精简解法" : "层先教学"}</button>
              <button onClick={() => navigator.clipboard?.writeText(result!.action!)}>复制</button>
              <button onClick={() => toEditor(result!.link!)}>制作动画</button>
              <button className="selected" onClick={() => window.open(result!.link)}>
                播放
              </button>
            </div>
          </>
        )}
      </Modal>
    </SceneShell>
  );
}
