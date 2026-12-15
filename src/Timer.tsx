import { Kind, names } from "./puzzles/model";
import { useEffect, useState } from "react";
import { recordScore } from "./Scores";

export function Timer({
  puzzle,
  order,
  scramble,
  onFinish,
}: {
  puzzle?: Kind;
  order: number;
  scramble: () => string;
  onFinish?: (ms: number, penalty?: "DNF" | "+2") => void;
}) {
  const [scene, setScene] = useState(scramble);
  const [inspect, setInspect] = useState(true);
  const [phase, setPhase] = useState<"idle" | "inspect" | "running" | "finished">("idle");
  const [since, setSince] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [penalty, setPenalty] = useState<"DNF" | "+2" | undefined>();
  const active = phase === "inspect" || phase === "running";
  function advance() {
    const now = performance.now();
    if (phase === "running") {
      const ms = Math.round(now - since);
      if (onFinish) {
        onFinish(ms, penalty);
        return;
      }
      recordScore({ puzzle, date: Date.now(), ms, moves: 0, order, scene, action: "", manual: true, penalty });
      setElapsed(ms);
      setPhase("finished");
    } else if (phase === "finished") {
      setScene(scramble());
      setPhase("idle");
      setPenalty(undefined);
      setElapsed(0);
    } else {
      const inspection = phase === "inspect" ? now - since : 0;
      setPenalty(inspection >= 17000 ? "DNF" : inspection >= 15000 ? "+2" : undefined);
      setSince(now);
      setElapsed(0);
      setPhase(phase === "idle" && inspect ? "inspect" : "running");
    }
  }
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setElapsed(performance.now() - since), 32);
    return () => clearInterval(timer);
  }, [since, active]);
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      if (!e.repeat) advance();
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  return (
    <section className="timer">
      <p>{puzzle ? names[puzzle] : order + " 阶"} · 按以下公式打乱实体魔方</p>
      <strong>{scene}</strong>
      <button
        className="clock"
        onPointerDown={(e) => {
          if (e.button === 0) advance();
        }}
        onClick={(e) => {
          if (e.detail === 0) advance();
        }}
      >
        {phase === "inspect"
          ? elapsed >= 17000
            ? "DNF"
            : elapsed >= 15000
              ? "+2"
              : Math.ceil((15000 - elapsed) / 1000)
          : (elapsed / 1000).toFixed(2) + " " + (penalty || "")}
        <small>
          {phase === "inspect"
            ? "开始复原"
            : phase === "running"
              ? "停止计时"
              : phase === "finished"
                ? "已记录 · 下一局"
                : inspect
                  ? "开始观察"
                  : "开始计时"}
        </small>
      </button>
      <label>
        <input type="checkbox" checked={inspect} disabled={active} onChange={(e) => setInspect(e.target.checked)} />
        15 秒观察
      </label>
      <small>
        按空格或点计时区。观察满 15 秒加 2 秒，满 17 秒记 DNF。
        {onFinish ? "本次成绩只计入本轮排名。" : "成绩与虚拟练习分开统计。"}
      </small>
    </section>
  );
}
