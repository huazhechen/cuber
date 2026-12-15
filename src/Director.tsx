import { annotate, Cue, CueEditor, cueAt } from "./Lesson";
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Captions, Clapperboard, Clipboard, FastForward, Pause, Settings, Share2 } from "lucide-react";
import * as THREE from "three";
import { configureRenderer } from "./cuber/three-compat";
import { COLORS } from "./cuber/define";
import { TwistNode } from "./cuber/twister";
import { playerLink, read, save, readReplay, StickerMap } from "./session";
import { applyStickers } from "./FaceNet";
import { SceneShell, Modal, IconButton, Playbar, PlaybarHandle, useAppContext, useAnimation } from "./Shell";
import Util from "./common/util";
import GIF from "./common/gif";
import ZIP from "./common/zip";

function scriptWarning(source: string, scene = false) {
  const stack: { mark: string; position: string }[] = [];
  const lines = source.split("\n");
  for (const [row, line] of lines.entries()) {
    const code = line.split("//")[0];
    for (let i = 0; i < code.length; i++) {
      const mark = code[i];
      const position = (scene ? "场景" : "动作") + "第 " + (row + 1) + " 行第 " + (i + 1) + " 列";
      if (mark === "(" || mark === "[") stack.push({ mark, position });
      else if (mark === ")" || mark === "]") {
        if (stack.pop()?.mark !== (mark === ")" ? "(" : "[")) return position + " 括号不匹配";
      } else if (!(scene && mark === "^") && !/[\s0-9xyzbsfdeulmrw'‘＇’*#~;.,:\-]/i.test(mark))
        return position + " 无法识别 “" + mark + "”";
    }
  }
  if (stack.length) return stack[stack.length - 1].position + " 缺少右括号";
  return "";
}

export default function Director() {
  const ctx = useAppContext();
  const playbar = useRef<PlaybarHandle>(null);
  const [incoming] = useState(() => readReplay(new URLSearchParams(location.search).get("data")));
  const [draft] = useState(() =>
    read<{ order?: number; scene: string; action: string; stickers?: StickerMap; cues?: Cue[] }>("director.draft", {
      scene: "x2^",
      action: "RUR'U'~",
    }),
  );
  const [importing, setImporting] = useState(!!incoming);
  const [order, setOrder] = useState(
    draft.order && Number.isInteger(draft.order) && draft.order >= 2 && draft.order <= 10 ? draft.order : 3,
  );
  const [cues, setCues] = useState<Cue[]>(draft.cues || []);
  const [editCues, setEditCues] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const cue = cueAt(cues, stepIndex);
  const composite = useMemo(() => document.createElement("canvas"), []);
  function compose() {
    if (composite.width !== pixel || composite.height !== pixel) composite.width = composite.height = pixel;
    const pen = composite.getContext("2d")!;
    pen.clearRect(0, 0, pixel, pixel);
    pen.drawImage(filmer.domElement, 0, 0);
    annotate(pen, ctx.world, cueAt(cues, playbar.current?.progress || 0));
    return pen;
  }
  const [stickers, setStickers] = useState(draft.stickers);
  const [scene, setScene] = useState(typeof draft.scene === "string" ? draft.scene : "x2^");
  const [action, setAction] = useState(typeof draft.action === "string" ? draft.action : "");
  const standard = action.startsWith("SSE:") ? Util.SSE2SIGN(order, action.slice(4)) : action;
  const warning = scriptWarning(scene, true) || scriptWarning(standard);
  const steps = useMemo(() => new TwistNode(standard).parse().map((move) => move.value), [standard]);
  useEffect(
    () => save("director.draft", { order, scene, action, stickers, cues }),
    [order, scene, action, stickers, cues],
  );
  useEffect(() => {
    ctx.world.order = order;
    ctx.world.cube.strip({});
    applyStickers(ctx.world, stickers);
    playbar.current?.init();
  }, [ctx, order, stickers]);
  function closeImport() {
    setImporting(false);
    window.history.replaceState(null, "", location.pathname + "?mode=director");
  }
  const [script, setScript] = useState(false);
  const [output, setOutput] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareLink, setShareLink] = useState("");
  const [recording, setRecording] = useState(false);
  const [pixel, setPixel] = useState(512);
  const [filmt, setFilmt] = useState<"gif" | "pngs" | "webm">("gif");
  const [delay, setDelay] = useState(2);
  const video = useRef<MediaRecorder | null>(null);
  const progress = useRef<HTMLProgressElement>(null);
  const supportsVideo =
    typeof MediaRecorder !== "undefined" &&
    MediaRecorder.isTypeSupported("video/webm") &&
    !!HTMLCanvasElement.prototype.captureStream;
  const filmer = useMemo(
    () => configureRenderer(new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true })),
    [],
  );
  useEffect(() => () => filmer.dispose(), [filmer]);
  const gif = useMemo(() => new GIF(COLORS), []);
  const zip = useMemo(() => new ZIP(), []);

  const renderFrame = () => {
    const width = ctx.world.width;
    const height = ctx.world.height;
    ctx.world.width = pixel;
    ctx.world.height = pixel;
    ctx.world.resize();
    filmer.clear();
    filmer.render(ctx.world.scene, ctx.world.camera);
    const pen = compose();
    ctx.world.width = width;
    ctx.world.height = height;
    ctx.world.resize();
    return pen;
  };
  const snap = () => {
    filmer.setSize(pixel, pixel, true);
    filmer.setClearColor(0xffffff, 0);
    renderFrame();
    Util.DOWNLOAD("cuber", "png", composite.toDataURL("image/png"));
  };
  const finish = () => {
    setRecording(false);
    if (filmt === "webm") {
      const recorder = video.current;
      // Give the canvas capture track time to deliver its final frame.
      window.setTimeout(() => {
        if (recorder?.state === "recording") recorder.stop();
      }, 100);
      return;
    }
    if (filmt === "gif") {
      gif.finish();
      const blob = new Blob([gif.out.getData() as BlobPart], { type: "image/gif" });
      Util.DOWNLOAD("cuber", "gif", URL.createObjectURL(blob));
    } else {
      zip.finish();
      const blob = new Blob([zip.out.getData() as BlobPart], { type: "application/zip" });
      Util.DOWNLOAD("cuber", "zip", URL.createObjectURL(blob));
    }
  };
  useAnimation(() => {
    if (!recording) return;
    const pen = renderFrame();
    if (filmt === "webm") {
      const track = video.current?.stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
      track?.requestFrame?.();
    }
    if (progress.current) progress.current.value = playbar.current?.progress || 0;
    if (filmt === "gif") {
      gif.add(new Uint8Array(pen.getImageData(0, 0, pixel, pixel).data.buffer), true);
    } else if (filmt === "pngs") {
      const raw = atob(composite.toDataURL("image/png").split(";base64,")[1]);
      const data = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i);
      zip.add(`cuber${zip.num}.png`, data);
    }
    if (playbar.current && !playbar.current.playing) finish();
  });
  const film = () => {
    if (recording) {
      finish();
      playbar.current?.init();
      return;
    }
    playbar.current?.init();
    filmer.setPixelRatio(1);
    filmer.setSize(pixel, pixel, true);
    if (filmt === "gif") {
      gif.start(pixel, pixel, delay);
      filmer.setClearColor(0xffffff, 1);
    } else if (filmt === "webm") {
      filmer.setClearColor(0xffffff, 1);
      renderFrame();
      const stream = composite.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        Util.DOWNLOAD("cuber", "webm", URL.createObjectURL(new Blob(chunks, { type: "video/webm" })));
      };
      video.current = recorder;
      recorder.start();
    } else {
      zip.init();
      filmer.setClearColor(0xffffff, 0);
    }
    playbar.current?.toggle();
    setRecording(true);
  };
  const share = () => {
    const url = playerLink(order, { scene, action: standard, stickers, cues });
    setShareLink(url);
    setShareOpen(true);
    navigator.clipboard?.writeText(url).catch(() => undefined);
  };
  return (
    <SceneShell
      ctx={ctx}
      mode="director"
      cue={cue}
      viewportHeight={248}
      lockOrder={recording}
      onOrder={() => {
        setOrder(ctx.world.order);
        setStickers(undefined);
      }}
    >
      <Modal title="导入动画" open={importing} onClose={closeImport}>
        <p>将这段动作导入编辑器会替换本机当前草稿。</p>
        <textarea readOnly value={incoming?.drama.action} />
        <div className="modal-actions">
          <button onClick={closeImport}>保留草稿</button>
          <button
            className="selected"
            onClick={() => {
              if (!incoming) return;
              setOrder(incoming.order);
              setScene(incoming.drama.scene);
              setAction(incoming.drama.action);
              setStickers(incoming.drama.stickers);
              setCues(incoming.drama.cues || []);
              closeImport();
            }}
          >
            导入
          </button>
        </div>
      </Modal>
      <div className="bottom-panel tall">
        <div className="toolbar primary-toolbar">
          <IconButton title="输出设置" disabled={recording} onClick={() => setOutput(true)}>
            <Settings />
          </IconButton>
          <IconButton title="截图" disabled={recording} onClick={snap}>
            <Camera />
          </IconButton>
          <IconButton title={recording ? "停止录制" : "导出动画"} disabled={!steps.length} onClick={film}>
            {recording ? <Pause /> : <Clapperboard />}
          </IconButton>
          <IconButton title="分享" disabled={recording} onClick={share}>
            <Share2 />
          </IconButton>
          <IconButton title="字幕与标注" disabled={recording} onClick={() => setEditCues(true)}>
            <Captions />
          </IconButton>
          <IconButton title="脚本" disabled={recording} onClick={() => setScript(true)}>
            <Clipboard />
          </IconButton>
        </div>
        <div className="script-row">
          <input
            aria-label="动画动作"
            disabled={recording}
            value={action}
            onChange={(e) => setAction(e.target.value)}
          />
          <IconButton disabled={recording} title="展开" onClick={() => setAction(steps.join(" "))}>
            <FastForward />
          </IconButton>
        </div>
        {recording ? (
          <progress ref={progress} aria-label="导出进度" max={steps.length} />
        ) : (
          <div className="timeline">
            {warning && <small role="status">{warning}</small>}
            {steps.map((step, i) => (
              <button
                key={i}
                aria-current={i + 1 === stepIndex ? "step" : undefined}
                onClick={() => playbar.current?.seek(i + 1)}
              >
                {step}
              </button>
            ))}
            {!steps.length && <small>输入动作后可逐步预览</small>}
          </div>
        )}
        <Playbar
          ref={playbar}
          onProgress={setStepIndex}
          ctx={ctx}
          scene={scene}
          action={standard}
          disabled={recording}
        />
      </div>
      <Modal title="字幕与标注" open={editCues} onClose={() => setEditCues(false)}>
        <CueEditor list={cues} total={steps.length} order={order} step={stepIndex} change={setCues} />
        <div className="modal-actions">
          <button className="selected" onClick={() => setEditCues(false)}>
            完成
          </button>
        </div>
      </Modal>
      <Modal title="脚本编辑" open={script} onClose={() => setScript(false)}>
        <div className="button-grid">
          {[
            ["插入角块", "R U R' U'", "右手四步", "观察右前角块的移动"],
            ["顶层十字", "F R U R' U' F'", "翻转顶棱", "保持底下两层完整"],
            ["小鱼", "R U R' U R U2 R'", "顶面定向", "比较顶角朝向"],
          ].map(([name, formula, text, hint]) => (
            <button
              key={name}
              onClick={() => {
                if (!window.confirm("用教学模板替换当前脚本和标注？")) return;
                setOrder(3);
                setStickers(undefined);
                setAction(formula);
                setScene("x2^");
                setCues([{ from: 0, to: formula.split(" ").length, text: text + "\n" + hint }]);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <label>
          场景
          <textarea value={scene} onChange={(e) => setScene(e.target.value)} />
        </label>
        <label>
          动作
          <textarea value={action} onChange={(e) => setAction(e.target.value)} />
        </label>
        <div className="modal-actions">
          {warning && <p role="alert">{warning}</p>}
          <button onClick={() => setAction(action + "\n~ ")}>添加停顿</button>
          <button onClick={() => setScript(false)}>完成</button>
        </div>
      </Modal>
      <Modal title="分享链接" open={shareOpen} onClose={() => setShareOpen(false)}>
        <textarea readOnly value={shareLink} />
        <div className="modal-actions">
          <button onClick={() => navigator.clipboard?.writeText(shareLink)}>复制</button>
          <button onClick={() => window.open(shareLink)}>打开</button>
        </div>
      </Modal>
      <Modal title="输出设置" open={output} onClose={() => setOutput(false)}>
        <div className="option-group">
          <strong>画布尺寸</strong>
          <div className="button-grid">
            {[128, 256, 512, 1024, 2048].map((item) => (
              <button key={item} className={pixel === item ? "selected" : ""} onClick={() => setPixel(item)}>
                {item}px
              </button>
            ))}
          </div>
        </div>
        <div className="option-group">
          {pixel >= 1024 && (
            <small>每帧原始画面约 {(pixel * pixel) / 262144} MiB。手机制作长动画建议先用 512px 预览。</small>
          )}
          <strong>导出格式</strong>
          <div className="button-grid">
            {(["gif", "pngs", "webm"] as const)
              .filter((f) => f !== "webm" || supportsVideo)
              .map((item) => (
                <button key={item} className={filmt === item ? "selected" : ""} onClick={() => setFilmt(item)}>
                  {item === "gif" ? "GIF 动画" : item === "webm" ? "WebM 视频" : "PNG 序列"}
                </button>
              ))}
          </div>
        </div>
        <div className="option-group" style={{ display: filmt === "gif" ? "grid" : "none" }}>
          <strong>GIF 帧延迟</strong>
          <div className="button-grid">
            {[2, 3, 4, 5, 6, 10].map((item) => (
              <button key={item} className={delay === item ? "selected" : ""} onClick={() => setDelay(item)}>
                {item} cs
              </button>
            ))}
          </div>
        </div>
      </Modal>
    </SceneShell>
  );
}
