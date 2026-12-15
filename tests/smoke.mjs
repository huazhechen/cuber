import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { existsSync, readFileSync } from "node:fs";

const base = pathToFileURL("offline/Cuber.html").href;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const startupContext = await browser.newContext({
    offline: true,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const startupPage = await startupContext.newPage();
  await startupPage.goto(base);
  assert.equal(await startupPage.locator(".startup h1").textContent(), "正在打开魔方栈");
  assert.equal(await startupPage.locator(".startup noscript").isVisible(), true);
  const panel = await startupPage.locator(".startup-panel").boundingBox();
  assert.ok(Math.abs(panel.y + panel.height / 2 - 422) < 2, "Startup panel should be vertically centered");
  await startupContext.close();
  const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("websocket", (ws) => errors.push(ws.url()));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.on("pageerror", (error) => {
    errors.push(error);
    console.error(error);
  });
  page.setDefaultTimeout(12000);
  const get = (text) => page.getByText(text, { exact: true }).filter({ visible: true }).first();
  const click = (text) => get(text).click();
  const title = (text) => page.getByTitle(text, { exact: true }).click();
  const shot = async (name) => {
    if (!process.env.SHOTS) return;
    await page.waitForTimeout(300);
    await page.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
  };
  const go = async (mode) => {
    await page.goto(base + "?mode=" + mode);
    await page.locator("canvas").waitFor();
    await shot(mode);
  };
  const read = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  const field = page.locator("textarea").first();
  await go("playground");
  await title("重新打乱");
  await field.focus();
  await page.keyboard.type("RU");
  await page.keyboard.press("Escape");
  await title("重新打乱");
  assert.equal(await field.inputValue(), "*");
  assert.equal((await read("playground")).history, "");
  await field.fill("R");
  await click("确定");
  await page.keyboard.press("k");
  await get("复原成功").waitFor();
  assert.equal((await read("scores"))[0].action, "R'");
  await click("知道了");
  await title("成绩中心");
  await shot("scores");
  await click("同局重练");
  assert.equal((await read("playground")).scene, "R");
  await page.reload();
  await title("成绩中心");
  assert.equal((await read("scores")).length, 1);
  await title("关闭");
  await page.evaluate(() => {
    const original = performance.now.bind(performance);
    window.clockOffset = 0;
    performance.now = () => original() + window.clockOffset;
  });
  await title("实体计时");
  await page.keyboard.press("Space");
  await get("开始复原").waitFor();
  await page.evaluate(() => (window.clockOffset = 18000));
  await page.keyboard.press("Space");
  await get("停止计时").waitFor();
  await page.keyboard.press("Space");
  await get("已记录 · 下一局").waitFor();
  assert.equal((await read("scores"))[0].manual, true);
  assert.equal((await read("scores"))[0].penalty, "DNF");
  await title("关闭");
  await title("成绩中心");
  const [csv] = await Promise.all([page.waitForEvent("download"), click("导出 CSV")]);
  assert.ok(readFileSync(await csv.path(), "utf8").includes("R'"));
  console.log("Practice and records passed");
  await title("关闭");
  await title("菜单");
  await click("控制");
  await click("快速练习");
  const [settings] = await Promise.all([page.waitForEvent("download"), click("导出配置")]);
  await click("慢速教学");
  assert.equal((await read("preferance")).frames, 35);
  await page.getByLabel("配置文件").setInputFiles(await settings.path());
  await get("配置已导入").waitFor();
  assert.equal((await read("preferance")).frames, 8);
  await page.setViewportSize({ width: 1366, height: 768 });
  await title("关闭");
  await shot("desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await go("helper");
  await click("清空");
  await get("已填 0 / 54").waitFor();
  await click("拍照");
  const photo = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 300;
    const ctx = canvas.getContext("2d");
    ["#F7FAFC", "#E6483D", "#FF8A2A", "#FFD84D", "#18A35D", "#2F6FEB", "#18A35D", "#18A35D", "#18A35D"].forEach(
      (c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect((i % 3) * 100, Math.floor(i / 3) * 100, 100, 100);
      },
    );
    return canvas.toDataURL().split(",")[1];
  });
  await page
    .getByLabel("选择魔方照片")
    .setInputFiles({ name: "face.png", mimeType: "image/png", buffer: Buffer.from(photo, "base64") });
  await click("应用到前面");
  await get("已填 9 / 54").waitFor();
  const face = (await read("helper-stickers")).F;
  assert.equal([24, 25, 26, 21, 22, 23, 18, 19, 20].map((i) => face[i]).join(""), "URLDFBFFF");
  await click("撤销");
  await get("已填 0 / 54").waitFor();
  await click("立体图");
  await click("重置");
  await click("求解");
  await get("魔方已还原。").waitFor();
  await title("关闭");
  await click("展开图");
  for (const [face, color, indices] of [
    ["上", "绿", [3, 6, 9]],
    ["前", "黄", [3, 6, 9]],
    ["下", "蓝", [3, 6, 9]],
    ["后", "白", [1, 4, 7]],
  ]) {
    await page.locator('[aria-label^="' + color + '色"]').click();
    for (const i of indices) await page.getByLabel(face + "面第" + i + "格").click();
  }
  await shot("net");
  const right = await page.getByLabel("后面第9格").boundingBox();
  assert.ok(right.x + right.width <= 390);
  await page.reload();
  await get("已填 54 / 54").waitFor();
  await click("求解");
  await field.waitFor();
  assert.equal((await field.inputValue()).trim(), "R'");
  await title("关闭");
  await page.setViewportSize({ width: 844, height: 390 });
  await shot("land");
  await page.setViewportSize({ width: 390, height: 844 });
  console.log("Helper solved a known R scramble");
  await go("algs");
  await title("编辑公式");
  await field.fill("U R");
  await click("应用");
  await page.reload();
  await get("个人公式").waitFor();
  await title("编辑公式");
  await click("恢复默认");
  await click("应用");
  await title("收藏");
  await click("训练");
  await shot("train");
  await page.getByText("我的收藏").click();
  await shot("prompt");
  assert.equal(await page.locator(".case-progress").isVisible(), false);
  await click("查看答案");
  await click("再练");
  await click("查看答案");
  await click("会了");
  await page.getByText("本轮完成", { exact: false }).waitFor();
  await page.reload();
  await page.getByTitle("取消收藏").waitFor();
  console.log("Study passed");
  await go("director");
  for (const action of ["RUR'U'~", "R U // 教学"]) {
    const input = page.locator(".script-row input");
    await input.fill(action);
    await page.reload();
    assert.equal(await input.inputValue(), action);
    await title("分享");
    const url = await field.inputValue();
    await page.goto(url);
    await click("脚本");
    assert.equal(await page.locator("textarea").last().inputValue(), action);
    await go("director");
  }
  await page.locator(".script-row input").fill("R");
  for (const [format, magic] of [
    ["GIF 动画", "474946"],
    ["PNG 序列", "504b"],
    ["WebM 视频", "1a45dfa3"],
  ]) {
    await title("输出设置");
    if (!(await get(format).count())) {
      await title("关闭");
      continue;
    }
    await click("128px");
    await click(format);
    await title("关闭");
    const [file] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), title("导出动画")]);
    const bytes = readFileSync(await file.path());
    assert.ok(bytes.length > 128 && bytes.toString("hex").startsWith(magic));
    if (format === "WebM 视频") {
      const colored = await page.evaluate(async (data) => {
        const video = document.createElement("video");
        video.muted = true;
        video.src = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: "video/webm" }));
        await video.play();
        const pen = document.createElement("canvas").getContext("2d");
        pen.drawImage(video, 0, 0);
        const rgba = pen.getImageData(0, 0, 128, 128).data;
        let count = 0;
        for (let i = 0; i < rgba.length; i += 4) if (Math.abs(rgba[i] - rgba[i + 2]) > 50) count++;
        URL.revokeObjectURL(video.src);
        return count;
      }, Array.from(bytes));
      assert.ok(
        colored > 300,
        "Expected a rendered cube in the first decoded frame, got " + colored + " colored pixels",
      );
    }
    console.log(format, bytes.length);
  }
  await go("player&data=eyJvcmRlciI6MywiZHJhbWEiOnsic2NlbmUiOiJ4Ml4iLCJhY3Rpb24iOiJSVVInVSd+In19");
  await click("脚本");
  assert.equal(await page.locator("textarea").last().inputValue(), "RUR'U'~");
  await title("关闭");
  await page.getByLabel("播放速度").selectOption("2");
  await title("下一步");
  await click("分享当前步骤");
  const stepLink = await field.inputValue();
  assert.equal(new URL(stepLink).searchParams.get("step"), "1");
  await page.goto(stepLink);
  await page.waitForFunction(() => document.querySelector('[aria-label="播放进度"]')?.value === "1");
  await page.goto(page.url().replace("mode=player", "mode=director"));
  await click("导入");
  assert.equal(await page.locator(".script-row input").inputValue(), "RUR'U'~");
  await page.goto(base + "?mode=help");
  await get("Cuber 使用帮助").waitFor();
  assert.deepEqual(errors, []);
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith("webgl") ? null : original.call(this, type, ...args);
    };
  });
  await page.goto(base);
  await get("暂时无法载入魔方").waitFor();
  await click("公式库");
  await page.locator(".alg-grid button").first().click();
  await shot("fallback");
  console.log("Draft, sharing and legacy links passed");
} finally {
  await browser.close();
}
