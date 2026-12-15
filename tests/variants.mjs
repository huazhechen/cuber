import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
const base = pathToFileURL("offline/Cuber.html").href;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 },
    offline: true,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const p = await context.newPage();
  const errors = [];
  context.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  context.on("page", (page) => {
    page.on("websocket", (ws) => errors.push(ws.url()));
    page.on("pageerror", (e) => errors.push(e.message));
  });
  p.on("websocket", (ws) => errors.push(ws.url()));
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(7000);
  const title = (s) => p.getByTitle(s, { exact: true }).tap();
  const tap = (s) => p.getByText(s, { exact: true }).filter({ visible: true }).first().tap();
  const shot = async (name) => {
    if (process.env.SHOTS) {
      await p.waitForTimeout(250);
      await p.screenshot({ path: process.env.SHOTS + "/" + name + ".png", scale: "css" });
    }
  };
  const get = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), k);
  await p.goto(base);
  const original = await p
    .locator(".viewport canvas")
    .waitFor()
    .then(() => get("playground"));
  await title("菜单");
  await shot("puzzle-menu");
  const cdp = await context.newCDPSession(p);
  async function swipe(x, y, dx, dy, cancel = false) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 6; i++) {
      await p.waitForTimeout(24);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }],
      });
    }
    await p.waitForTimeout(50);
    await cdp.send("Input.dispatchTouchEvent", { type: cancel ? "touchCancel" : "touchEnd", touchPoints: [] });
  }
  for (const [kind, name, scene, solve] of [
    ["mirror", "镜面魔方", "R U", "U' R'"],
    ["pyraminx", "金字塔", "3U R u", "u' R' 3U'"],
    ["skewb", "斜转魔方", "L B", "B' L'"],
    ["megaminx", "五魔方", "R++ D-- U", "U' D++ R--"],
  ]) {
    const key = "puzzle." + kind;
    await p.locator(".puzzle-picker button").filter({ hasText: name }).tap();
    const canvas = p.locator('canvas[aria-label="' + name + '"]');
    await canvas.waitFor();
    await shot(kind);
    if (kind === "mirror") {
      await title("菜单");
      await tap("换成金色");
      await title("关闭");
      assert.equal((await get(key)).gold, true);
      await shot("gold");
      await title("菜单");
      await tap("换成银色");
      await title("关闭");
    }
    await p.setViewportSize({ width: 852, height: 393 });
    await p.waitForFunction(
      () => document.querySelector("canvas").width === document.querySelector("canvas").clientWidth * 2,
    );
    const landscape = await canvas.boundingBox();
    assert.ok(landscape.width < 535 && landscape.height <= 393);
    await shot(kind + "-landscape");
    await p.setViewportSize({ width: 393, height: 852 });
    await p.waitForFunction(() => document.querySelector("canvas").width === 786);
    const box = await canvas.boundingBox();
    assert.equal(box.width, 393);
    const action = async () => (await get(key))?.action ?? "";
    await swipe(40, 145, 155, 20, true);
    await swipe(40, 145, 5, 0);
    assert.equal(await action(), "");
    const before = await canvas.screenshot();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 40, y: 145 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 115, y: 145 }] });
    await p.waitForTimeout(100);
    const during = await canvas.screenshot();
    assert.notDeepEqual(during, before, "Whole puzzle must follow the pointer before release");
    await shot(kind + "-drag");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 152, y: 255 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForFunction((k) => JSON.parse(localStorage.getItem(k) || "{}").action === "y'", key);
    assert.equal((await get(key)).start, 0);
    await title("撤销");
    assert.equal(await action(), "");
    await swipe(28, 350, 0, -120);
    assert.equal(await action(), kind === "pyraminx" ? "z'" : "x");
    await title("撤销");
    await swipe(356, 150, 0, 110);
    assert.equal(await action(), kind === "pyraminx" ? "x'" : "z");
    await title("撤销");
    await swipe(30, 145, kind === "pyraminx" ? 330 : 235, 0);
    assert.equal(await action(), kind === "pyraminx" ? "y" : "y2'");
    await title("撤销");
    assert.equal(await action(), "");
    if (kind === "pyraminx") {
      for (const [x, y, dy, token] of [
        [180, 273, 4, "u"],
        [171, 326, 6, "2U"],
        [173, 415, 12, "3U"],
        [80, 425, 12, "3U"],
      ]) {
        await swipe(x, y, 60, dy);
        assert.equal((await get(key)).action, token + "'");
        await title("撤销");
        assert.equal(await canvas.getAttribute("data-solved"), "true");
      }
      await swipe(60, 130, 110, 0);
      await swipe(173, 415, 60, 12);
      assert.equal(await action(), "y' 3U'");
      await title("撤销");
      await title("重置视角");
      assert.equal(await action(), "y' y");
    }
    await swipe(190, 390, 70, 30, true);
    assert.equal(await canvas.getAttribute("data-solved"), "true");
    await swipe(190, 390, 70, 30);
    await p.waitForFunction(() => document.querySelector("canvas").dataset.solved === "false");
    assert.ok((await get(key)).action);
    await title("撤销");
    assert.equal(await action(), kind === "pyraminx" ? "y' y" : "");
    assert.equal(await canvas.getAttribute("data-solved"), "true");
    await title("重新打乱");
    await tap("确定");
    await shot(kind + "-mix");
    assert.ok((await get(key)).scene);
    await title("重新打乱");
    await p.locator("textarea").fill("?");
    await tap("确定");
    await p.getByRole("alert").waitFor();
    await p.locator("textarea").fill(scene);
    await tap("确定");
    await tap("转动键");
    await tap("反向");
    const keys = p.locator(".variant-keys");
    await keys
      .getByText("U'", { exact: true })
      .or(keys.getByText("L'", { exact: true }))
      .first()
      .tap();
    await title("撤销");
    await p.reload();
    await canvas.waitFor();
    assert.equal((await get(key)).scene, scene);
    await tap("转动键");
    let flipped = false;
    for (const token of solve.split(" ")) {
      const reverse = token.endsWith("'") || token.endsWith("--");
      if (flipped !== reverse) {
        await tap("反向");
        flipped = reverse;
      }
      await keys.getByText(token, { exact: true }).tap();
    }
    await p.getByRole("dialog", { name: "复原成功" }).waitFor();
    const score = (await get("scores"))[0];
    assert.equal(score.puzzle, kind);
    assert.equal(score.action, solve);
    assert.equal(score.moves, solve.split(" ").length);
    await tap("知道了");
    await title("成绩中心");
    await p.getByText(/· 1 局/).waitFor();
    const [player] = await Promise.all([p.waitForEvent("popup"), tap("复盘")]);
    player.setDefaultTimeout(7000);
    const replay = player.locator("canvas");
    await replay.waitFor();
    assert.equal(await replay.getAttribute("data-solved"), "false");
    await player.getByTitle("播放", { exact: true }).tap();
    await player.waitForFunction(() => document.querySelector("canvas")?.dataset.solved === "true");
    await player.getByTitle("上一步").tap();
    assert.equal(await replay.getAttribute("data-solved"), "false");
    await player.close();
    await tap("同局重练");
    assert.equal((await get(key)).action, "");
    await title("菜单");
    console.log(kind, "touch, custom scramble, undo, persistence, score and replay passed");
  }
  await tap("本机备份");
  const [backup] = await Promise.all([p.waitForEvent("download"), tap("导出本地备份")]);
  await p.getByLabel("选择备份").setInputFiles(await backup.path());
  await p.evaluate(() => localStorage.removeItem("puzzle.mirror"));
  await tap("确认替换本机数据");
  await p.waitForFunction(() => localStorage.getItem("puzzle.mirror") !== null);
  await p.waitForLoadState();
  assert.equal((await get("puzzle.mirror")).scene, "R U");
  await title("菜单");
  await tap("3 阶");
  await p.locator(".playground canvas").waitFor();
  assert.equal((await get("playground")).scene, original.scene);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
