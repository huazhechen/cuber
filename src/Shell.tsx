import { Picker } from "./puzzles/Picker";
import { annotate, Cue, useMark } from "./Lesson";
import { Preferences } from "./Preferences";
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Menu,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import * as THREE from "three";
import World from "./cuber/world";
import { HelpContent } from "./Help";
import { COLORS } from "./cuber/define";
import { PaletteData, PreferanceData } from "./data";
import { TwistAction, TwistNode } from "./cuber/twister";
import Toucher from "./vue/Viewport/toucher";
import { clearCuber } from "./session";
import { configureRenderer } from "./cuber/three-compat";

type Mode = "playground" | "helper" | "algs" | "director" | "player" | "help";
export type AppContext = {
  world: World;
  preferance: PreferanceData;
  palette: PaletteData;
};

export const modeLabels: Record<Mode, string> = {
  playground: "练习",
  helper: "求解",
  algs: "公式",
  director: "动画",
  player: "播放",
  help: "帮助",
};

export function readMode(): Mode {
  const mode = new URLSearchParams(location.search).get("mode") as Mode | null;
  return mode && modeLabels[mode] ? mode : "playground";
}

export function openMode(mode: Mode): void {
  const url = mode === "playground" ? location.pathname : `${location.pathname}?mode=${mode}`;
  window.location.assign(url);
}

function useWindowSize() {
  const measure = () => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  });
  const [size, setSize] = useState(measure);
  useEffect(() => {
    const resize = () => setSize(measure());
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("resize", resize);
    };
  }, []);
  return size;
}

export function useAppContext(): AppContext {
  return useMemo(() => {
    const world = new World();
    return {
      world,
      preferance: new PreferanceData(world),
      palette: new PaletteData(world),
    };
  }, []);
}

export function useAnimation(callback: () => void): void {
  const cb = useRef(callback);
  cb.current = callback;
  useEffect(() => {
    let live = true;
    const loop = () => {
      if (!live) return;
      cb.current();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return () => {
      live = false;
    };
  }, []);
}

function Viewport({ ctx, bottom, right, cue }: { ctx: AppContext; bottom: number; right: number; cue?: Cue }) {
  const overlay = useRef<HTMLCanvasElement>(null);
  useMark(ctx.world, cue);
  React.useLayoutEffect(() => {
    ctx.world.dirty = true;
  }, [ctx.world, cue]);
  const host = useRef<HTMLDivElement>(null);
  const renderer = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.style.outline = "none";
    const instance = configureRenderer(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
    instance.autoClear = false;
    instance.setClearColor(COLORS.White, 0);

    return instance;
  }, []);
  const toucher = useMemo(() => new Toucher(), []);

  const draw = useCallback(() => {
    if (ctx.world.dirty || ctx.world.cube.dirty) {
      renderer.clear();
      renderer.render(ctx.world.scene, ctx.world.camera);
      const layer = overlay.current;
      if (layer) {
        if (layer.width !== renderer.domElement.width || layer.height !== renderer.domElement.height) {
          layer.width = renderer.domElement.width;
          layer.height = renderer.domElement.height;
        }
        const pen = layer.getContext("2d")!;
        pen.clearRect(0, 0, layer.width, layer.height);
        annotate(pen, ctx.world, cue);
      }
      ctx.world.dirty = false;
      ctx.world.cube.dirty = false;
      return true;
    }
    return false;
  }, [ctx.world, renderer, cue]);

  useAnimation(draw);
  React.useLayoutEffect(() => {
    const box = host.current!;
    // Never let the device-pixel buffer determine the CSS viewport on mobile.
    const resize = () => {
      const width = box.clientWidth,
        height = box.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      ctx.world.width = width;
      ctx.world.height = height;
      ctx.world.resize();
      renderer.setDrawingBufferSize(width, height, ratio);
      ctx.world.dirty = true;
    };
    resize();
    box.appendChild(renderer.domElement);
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      renderer.domElement.remove();
    };
  }, [ctx, renderer]);
  useEffect(() => {
    toucher.init(renderer.domElement, ctx.world.controller.touch);
    const wheel = (e: WheelEvent) => {
      if (e.target !== renderer.domElement) return;
      const next = Math.max(0, Math.min(100, ctx.preferance.scale + (e.deltaY > 0 ? -10 : 10)));
      ctx.preferance.scale = next;
      ctx.preferance.save();
    };
    document.addEventListener("wheel", wheel, false);
    return () => {
      document.removeEventListener("wheel", wheel);
      toucher.dispose();
      renderer.dispose();
    };
  }, [ctx, renderer, toucher]);

  return (
    <div className="viewport" style={{ bottom, right }} ref={host}>
      {cue && <canvas aria-hidden className="caption-layer" ref={overlay} />}
    </div>
  );
}

export function IconButton({
  title,
  onClick,
  disabled = false,
  active = false,
  children,
}: {
  title: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button className={`icon-button ${active ? "active" : ""}`} title={title} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function Modal({
  title,
  open,
  onClose,
  children,
  className = "",
  backdropClassName = "",
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  backdropClassName?: string;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const node = dialog.current;
    if (!open || !node) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(
        node.querySelectorAll<HTMLElement>("button:enabled, input:enabled, textarea, select:enabled, a[href]"),
      );
    if (!node.contains(previous)) focusable()[0]?.focus();
    function keys(event: KeyboardEvent) {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== node) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      const end = items[items.length - 1];
      if (document.activeElement === (event.shiftKey ? items[0] : end)) {
        event.preventDefault();
        (event.shiftKey ? end : items[0])?.focus();
      }
    }
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("keydown", keys);
      previous?.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div
      className={`modal-backdrop ${backdropClassName}`}
      role="dialog"
      ref={dialog}
      aria-label={title}
      aria-modal="true"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`modal ${className}`}>
        <header>
          <strong>{title}</strong>
          <IconButton title="关闭" onClick={onClose}>
            <X />
          </IconButton>
        </header>
        {children}
      </div>
    </div>
  );
}

function SettingsPanel({
  ctx,
  mode,
  onOrder,
  lockOrder = false,
}: {
  ctx: AppContext;
  mode: Mode;
  onOrder?: () => void;
  lockOrder?: boolean;
}) {
  const [, force] = useState(0);
  const [open, setOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [scrubbingCamera, setScrubbingCamera] = useState(false);
  const [tab, setTab] = useState<"order" | "camera" | "control" | "appear" | "palette">("order");
  const update = () => {
    ctx.preferance.save();
    force((i) => i + 1);
  };
  const setPref = (key: keyof PreferanceData, value: number | boolean) => {
    (ctx.preferance as unknown as Record<string, number | boolean>)[key] = value;
    update();
  };
  const setColor = (key: string, value: string) => {
    ctx.palette.color(key, value);
    ctx.palette.save();
    force((i) => i + 1);
  };
  const resetConfig = () => {
    ctx.palette.reset();
    ctx.preferance.reset();
    force((i) => i + 1);
  };
  useEffect(() => {
    if (!scrubbingCamera) return;
    const finish = () => setScrubbingCamera(false);
    window.addEventListener("pointerup", finish);
    window.addEventListener("mouseup", finish);
    window.addEventListener("touchend", finish);
    window.addEventListener("touchcancel", finish);
    window.addEventListener("blur", finish);
    return () => {
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("mouseup", finish);
      window.removeEventListener("touchend", finish);
      window.removeEventListener("touchcancel", finish);
      window.removeEventListener("blur", finish);
    };
  }, [scrubbingCamera]);

  return (
    <>
      <button className="floating-menu" title="菜单" onClick={() => setOpen(true)}>
        <Menu />
      </button>
      <Modal
        title="Cuber 控制台"
        open={open}
        onClose={() => setOpen(false)}
        className={`settings-modal live-preview ${scrubbingCamera ? "scrubbing-preview" : ""}`}
        backdropClassName="preview-backdrop"
      >
        <div className="settings-chrome">
          <nav className="mode-nav">
            {(["playground", "helper", "algs", "director"] as Mode[]).map((item) => (
              <button key={item} className={mode === item ? "selected" : ""} onClick={() => openMode(item)}>
                {modeLabels[item]}
              </button>
            ))}
          </nav>
          <div className="settings-tabs-row">
            <div className="settings-tabs">
              {[
                ["order", "阶数", <Settings key="o" />],
                ["camera", "镜头", <Camera key="c" />],
                ["control", "控制", <SlidersHorizontal key="s" />],
                ["appear", "显示", <Sparkles key="a" />],
                ["palette", "配色", <Palette key="p" />],
                ["help", "帮助", <HelpCircle key="h" />],
              ].map(([key, label, icon]) => (
                <button
                  key={key as string}
                  className={tab === key ? "selected" : ""}
                  onClick={() => {
                    if (key === "help") {
                      setHelpOpen(true);
                    } else {
                      setTab(key as typeof tab);
                    }
                  }}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="settings-content">
          {tab === "order" && (
            <>
              <div className="button-grid">
                {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((order) => (
                  <button
                    key={order}
                    className={ctx.world.order === order ? "selected" : ""}
                    disabled={lockOrder}
                    onClick={() => {
                      ctx.world.order = order;
                      ctx.preferance.refresh();
                      onOrder?.();
                    }}
                  >
                    {order} 阶
                  </button>
                ))}
              </div>
              {mode === "playground" && <Picker />}
            </>
          )}
          {tab === "camera" && (
            <div className="control-stack">
              <Range
                label="缩放"
                value={ctx.preferance.scale}
                onScrubStart={() => setScrubbingCamera(true)}
                onScrubEnd={() => setScrubbingCamera(false)}
                onChange={(v) => setPref("scale", v)}
              />
              <Range
                label="透视"
                value={ctx.preferance.perspective}
                onScrubStart={() => setScrubbingCamera(true)}
                onScrubEnd={() => setScrubbingCamera(false)}
                onChange={(v) => setPref("perspective", v)}
              />
              <Range
                label="水平角"
                value={ctx.preferance.angle}
                onScrubStart={() => setScrubbingCamera(true)}
                onScrubEnd={() => setScrubbingCamera(false)}
                onChange={(v) => setPref("angle", v)}
              />
              <Range
                label="俯仰角"
                value={ctx.preferance.gradient}
                onScrubStart={() => setScrubbingCamera(true)}
                onScrubEnd={() => setScrubbingCamera(false)}
                onChange={(v) => setPref("gradient", v)}
              />
              <Range
                label="自发光"
                value={ctx.preferance.stickerEmission}
                onScrubStart={() => setScrubbingCamera(true)}
                onScrubEnd={() => setScrubbingCamera(false)}
                onChange={(v) => setPref("stickerEmission", v)}
              />
            </div>
          )}
          {tab === "control" && (
            <div className="control-stack">
              <Range
                label="动画帧"
                value={ctx.preferance.frames}
                min={4}
                max={60}
                onChange={(v) => setPref("frames", v)}
              />
              <Range label="灵敏度" value={ctx.preferance.sensitivity} onChange={(v) => setPref("sensitivity", v)} />
              <Preferences ctx={ctx} refresh={update} />
            </div>
          )}
          {tab === "appear" && (
            <div className="toggle-grid">
              {[
                ["thickness", "厚贴纸"],
                ["mirror", "镜面"],
                ["hollow", "空心"],
                ["arrow", "箭头"],
                ["shadow", "光影"],
                ["dark", "深色界面"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  className={Boolean((ctx.preferance as unknown as Record<string, boolean>)[key]) ? "selected" : ""}
                  onClick={() =>
                    setPref(
                      key as keyof PreferanceData,
                      !Boolean((ctx.preferance as unknown as Record<string, boolean>)[key]),
                    )
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === "palette" && (
            <div className="palette-grid">
              {["R", "L", "U", "D", "F", "B", "Core", "High", "Gray"].map((key) => (
                <label key={key} className="palette-card">
                  <input type="color" value={COLORS[key]} onChange={(e) => setColor(key, e.target.value)} />
                  <span>{key}</span>
                </label>
              ))}
              <button
                className="palette-card palette-reset"
                onClick={() => {
                  ctx.palette.reset();
                  update();
                }}
              >
                恢复默认
              </button>
            </div>
          )}
        </div>
      </Modal>
      <Modal title="Cuber 使用帮助" open={helpOpen} onClose={() => setHelpOpen(false)} className="help-modal">
        <div className="help-modal-body">
          <HelpContent compact />
          <div className="danger-zone">
            <button className="settings-reset danger" onClick={() => setResetOpen(true)}>
              <Trash2 />
              <span>重置数据</span>
            </button>
          </div>
        </div>
      </Modal>
      <Modal title="重置数据" open={resetOpen} onClose={() => setResetOpen(false)}>
        <p>重置配置会恢复默认设置。选择“全部”还会删除本机的成绩、公式进度、练习记录、录色和动画草稿。</p>
        <div className="modal-actions">
          <button onClick={() => setResetOpen(false)}>取消</button>
          <button
            onClick={() => {
              resetConfig();
              setResetOpen(false);
            }}
          >
            配置
          </button>
          <button
            className="danger"
            onClick={() => {
              clearCuber();
              location.reload();
            }}
          >
            全部
          </button>
        </div>
      </Modal>
    </>
  );
}

function Range({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  onScrubStart,
  onScrubEnd,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  onScrubStart?: () => void;
  onScrubEnd?: () => void;
}) {
  return (
    <label className="range-row">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Some range implementations do not expose pointer capture reliably.
          }
          onScrubStart?.();
        }}
        onMouseDown={onScrubStart}
        onTouchStart={onScrubStart}
        onPointerUp={onScrubEnd}
        onPointerCancel={onScrubEnd}
        onMouseUp={onScrubEnd}
        onTouchEnd={onScrubEnd}
        onTouchCancel={onScrubEnd}
        onBlur={onScrubEnd}
        onChange={(e) => {
          onScrubStart?.();
          onChange(Number(e.target.value));
        }}
      />
      <b>{value}</b>
    </label>
  );
}

export type PlaybarHandle = {
  init: () => void;
  toggle: () => void;
  playing: boolean;
  progress: number;
  seek: (step: number) => void;
};

export const Playbar = forwardRef<
  PlaybarHandle,
  {
    ctx: AppContext;
    scene: string;
    action: string;
    moveHeader?: React.ReactNode;
    disabled?: boolean;
    rangeStart?: number;
    rangeEnd?: number;
    onSettled?: () => void;
    onProgress?: (step: number) => void;
  }
>(({ ctx, scene, action, moveHeader, disabled = false, onSettled, onProgress, rangeStart = 0, rangeEnd }, ref) => {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  React.useLayoutEffect(() => onProgress?.(progress), [progress, onProgress]);
  const actions = useMemo(() => new TwistNode(action).parse(), [action]);
  const playingRef = useRef(false);
  const progressRef = useRef(0);
  const actionsRef = useRef(actions);
  const limit = useRef(rangeEnd);
  limit.current = rangeEnd;
  const onSettledRef = useRef(onSettled);
  playingRef.current = playing;
  progressRef.current = progress;
  actionsRef.current = actions;
  onSettledRef.current = onSettled;

  const init = useCallback(() => {
    ctx.world.controller.lock = false;
    playingRef.current = false;
    progressRef.current = 0;
    setPlaying(false);
    setProgress(0);
    const setup = scene.replace("^", `(${action.replace(/\/\/[^\n]*/g, "")})'`);
    ctx.world.cube.twister.setup(setup);
  }, [action, ctx.world, scene]);

  const seek = (value: number) => {
    value = Math.min(actions.length, Math.max(0, Math.floor(value)));
    init();
    for (let i = 0; i < value; i++) ctx.world.cube.twister.twist(actions[i], true, true);
    progressRef.current = value;
    setProgress(value);
  };

  const forward = () => {
    if (progressRef.current >= actions.length) return;
    if (progressRef.current === 0) init();
    playingRef.current = false;
    setPlaying(false);
    const item = actions[progressRef.current];
    progressRef.current += 1;
    setProgress(progressRef.current);
    ctx.world.cube.twister.twist(item, false, true);
  };

  const backward = () => {
    if (progressRef.current === 0) return;
    playingRef.current = false;
    setPlaying(false);
    const item = actions[progressRef.current - 1];
    progressRef.current -= 1;
    setProgress(progressRef.current);
    ctx.world.cube.twister.twist(new TwistAction(item.sign, !item.reverse, item.times), false, true);
  };

  useEffect(init, [init]);
  useEffect(() => {
    ctx.world.controller.disable = playing;
  }, [ctx.world, playing]);
  useEffect(() => {
    ctx.world.controller.lock = progress > 0;
  }, [ctx.world, progress]);

  const step = useCallback(() => {
    if (!playingRef.current) return;
    const list = actionsRef.current;
    if (progressRef.current >= (limit.current ?? list.length)) {
      playingRef.current = false;
      setPlaying(false);
      onSettledRef.current?.();
      return;
    }
    let next = progressRef.current;
    do {
      const item = list[next++];
      // A separator or reset can synchronously invoke the cube callback.
      if ([";", "#", "*"].includes(item.sign)) {
        playingRef.current = false;
        ctx.world.cube.twister.twist(item, true, true);
        progressRef.current = next;
        setProgress(next);
        playingRef.current = true;
        requestAnimationFrame(step);
        return;
      }
      const success = ctx.world.cube.twister.twist(item, false, false);
      if (success) {
        progressRef.current = next;
        setProgress(next);
        break;
      } else {
        next--;
        break;
      }
    } while (next < list.length);
  }, [ctx.world]);

  useEffect(() => {
    const callback = () => step();
    ctx.world.callbacks.push(callback);
    return () => {
      ctx.world.callbacks = ctx.world.callbacks.filter((item) => item !== callback);
    };
  }, [ctx.world, step]);

  const toggle = useCallback(() => {
    if (playingRef.current) {
      playingRef.current = false;
      setPlaying(false);
      return;
    }
    if (progressRef.current <= rangeStart || progressRef.current >= (limit.current ?? actionsRef.current.length))
      seek(rangeStart);
    playingRef.current = true;
    setPlaying(true);
    step();
  }, [init, step, rangeStart]);

  useImperativeHandle(
    ref,
    () => ({
      init,
      toggle,
      seek,
      get progress() {
        return progressRef.current;
      },
      get playing() {
        return playingRef.current;
      },
    }),
    [init, toggle],
  );

  const moveStrip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = moveStrip.current;
    const active = strip?.children[Math.max(0, progress - 1)] as HTMLElement | undefined;
    if (!strip || !active) return;
    strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    strip.scrollTop = active.offsetTop - (strip.clientHeight - active.offsetHeight) / 2;
  }, [progress, actions]);

  const replay = !playing && progress > 0 && progress === actions.length;
  const chaos = progress === 0 && ctx.world.cube.history.length !== 0;
  return (
    <div className="playbar">
      {moveHeader && (
        <>
          <div className="case-heading">
            {moveHeader}
            <small>
              {progress} / {actions.length} 步
            </small>
          </div>
          <div className="case-progress" ref={moveStrip}>
            {actions.map((move, i) => (
              <button key={i} aria-current={progress === i + 1 ? "step" : undefined} onClick={() => seek(i + 1)}>
                {move.value.replace(/'/g, "′")}
              </button>
            ))}
          </div>
        </>
      )}
      <input
        type="range"
        disabled={disabled}
        aria-label="播放进度"
        min={0}
        max={actions.length}
        value={progress}
        style={
          moveHeader ? { backgroundSize: `${(100 * progress) / (actions.length || 1)}% 4px, 100% 4px` } : undefined
        }
        onChange={(e) => seek(Number(e.target.value))}
      />
      <div className="toolbar">
        <IconButton title="回到开始" disabled={disabled || (progress === 0 && !chaos)} onClick={init}>
          <SkipBack />
        </IconButton>
        <IconButton title="上一步" disabled={disabled || progress === 0 || chaos} onClick={backward}>
          <ChevronLeft />
        </IconButton>
        <IconButton
          title={playing ? "暂停" : replay ? "重新播放" : "播放"}
          disabled={disabled || (!replay && progress === actions.length) || chaos}
          onClick={toggle}
        >
          {playing ? <Pause /> : replay ? <RotateCcw /> : <Play />}
        </IconButton>
        <IconButton title="下一步" disabled={disabled || progress === actions.length || chaos} onClick={forward}>
          <ChevronRight />
        </IconButton>
        <IconButton
          title="跳到结尾"
          disabled={disabled || progress === actions.length || chaos}
          onClick={() => seek(actions.length)}
        >
          <SkipForward />
        </IconButton>
      </div>
    </div>
  );
});

export function SceneShell({
  ctx,
  mode,
  viewportHeight,
  cue,
  children,
  onOrder,
  lockOrder,
}: {
  ctx: AppContext;
  mode: Mode;
  viewportHeight: number;
  cue?: Cue;
  children: React.ReactNode;
  onOrder?: () => void;
  lockOrder?: boolean;
}) {
  const { width, height } = useWindowSize();
  const side = height <= 540 && width >= 660 && (mode === "helper" || mode === "director");
  useEffect(() => {
    ctx.preferance.refresh();
    ctx.palette.refresh();
  }, [ctx]);
  return (
    <main className={"app-shell " + (mode === "algs" ? "cfop" : mode) + (side ? " side" : "")}>
      <nav className="quick-nav" aria-label="工具">
        {(["playground", "helper", "algs", "director"] as Mode[]).map((m) => (
          <button
            key={m}
            aria-current={m === mode ? "page" : undefined}
            disabled={m === mode}
            onClick={() => openMode(m)}
          >
            {modeLabels[m]}
          </button>
        ))}
      </nav>
      <SettingsPanel ctx={ctx} mode={mode} onOrder={onOrder} lockOrder={lockOrder} />
      <Viewport ctx={ctx} cue={cue} bottom={side ? 0 : viewportHeight} right={side ? 344 : 0} />
      {children}
    </main>
  );
}
