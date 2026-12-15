import { useEffect, useRef, useState } from "react";
import { connectGanCube, type GanCubeConnection } from "gan-web-bluetooth";
import { SmartSession } from "./smart-session";
import { FaceNet, fromFacelets } from "./FaceNet";
import { recordScore } from "./Scores";
import { playerLink } from "./session";

const solved = (s: string) => !!s && s.match(/.{9}/g)?.every((face) => new Set(face).size === 1);
export default function Smart() {
  const connection = useRef<GanCubeConnection | null>(null);
  const session = useRef<SmartSession | null>(null);
  const [status, setStatus] = useState("请保持白面朝上、绿面朝前。连接后按需读取实体状态。");
  const [address, setAddress] = useState("");
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState("");
  const [armed, setArmed] = useState(false);
  const [replay, setReplay] = useState("");
  const mounted = useRef(true);
  const armedRef = useRef(false);
  const arm = (v: boolean) => {
    armedRef.current = v;
    setArmed(v);
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void connection.current?.disconnect();
      connection.current = null;
    };
  }, []);
  async function connect() {
    setBusy(true);
    try {
      const link = await connectGanCube(async () => address.trim() || null);
      if (!mounted.current) {
        await link.disconnect();
        return;
      }
      connection.current = link;
      const s = new SmartSession();
      session.current = s;
      setActive(true);
      setStatus(link.deviceName + " · 已连接，等待读取");
      link.events$.subscribe((event) => {
        if (!mounted.current || link !== connection.current) return;
        if (event.type === "DISCONNECT") {
          connection.current = null;
          setActive(false);
          arm(false);
          setState("");
          setStatus("连接已断开");
        }
        if (event.type === "FACELETS" && !armedRef.current) {
          s.sync(event.facelets);
          setState(s.initial);
          setStatus(link.deviceName + " · 已同步");
        }
        if (event.type === "MOVE") {
          const now = performance.now();
          const current = s.move(event.move.trim(), now);
          if (!current) return;
          setState(current);
          setStatus("最近动作 " + event.move + " · " + s.moves.length + " 步");
          if (armedRef.current && solved(current)) {
            arm(false);
            const ms = Math.max(1, Math.round(now - s.start));
            const action = s.moves.join(" ");
            const stickers = fromFacelets(s.initial);
            recordScore({
              order: 3,
              scene: "",
              action,
              stickers,
              moves: s.moves.length,
              date: Date.now(),
              ms,
              smart: true,
            });
            setReplay(playerLink(3, { scene: "", action, stickers }));
            setStatus("已复原 · " + (ms / 1000).toFixed(2) + " 秒 · " + s.moves.length + " 步");
          }
        }
      });
      await link.sendCubeCommand({ type: "REQUEST_FACELETS" });
    } catch {
      await connection.current?.disconnect().catch(() => {});
      setActive(false);
      setStatus("未能连接。请确认设备已唤醒，必要时填写魔方蓝牙地址。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h3>GAN 智能魔方</h3>
      <p>支持兼容 GAN Gen2、Gen3、Gen4 的三阶魔方。蓝牙直连，设备地址仅用于本次连接。</p>
      {!("bluetooth" in navigator) ? (
        <p>此浏览器未开放 Web Bluetooth。可在支持蓝牙的 Chrome 浏览器中打开，或使用首页的实体计时。</p>
      ) : (
        <>
          {!active ? (
            <>
              <input
                type="text"
                placeholder="可选蓝牙地址 AA:BB:CC:DD:EE:FF"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <button
                disabled={busy || (!!address && !/^([a-f0-9]{2}:){5}[a-f0-9]{2}$/i.test(address))}
                onClick={connect}
              >
                {busy ? "连接中…" : "连接魔方"}
              </button>
            </>
          ) : (
            <div className="helper-tools">
              <button
                disabled={armed}
                onClick={() =>
                  connection.current
                    ?.sendCubeCommand({ type: "REQUEST_FACELETS" })
                    .catch(() => setStatus("读取失败，请重连。"))
                }
              >
                重新读取
              </button>
              <button
                disabled={!state || !!solved(state)}
                onClick={() => {
                  session.current!.sync(state);
                  arm(!armed);
                  setStatus(armed ? "已取消" : "首步开始计时，复原自动停止。");
                }}
              >
                {armed ? "取消" : "准备复原"}
              </button>
              <button onClick={() => connection.current?.disconnect()}>断开</button>
            </div>
          )}
          <p role="status">{status}</p>
          {state && <FaceNet map={fromFacelets(state)} paint={() => {}} />}
          {replay && <button onClick={() => window.open(replay)}>复盘本次</button>}
          <small>先打乱实体魔方，再点准备复原。按接收首步至末步的时间计分，关闭窗口即断开。</small>
        </>
      )}
    </>
  );
}
