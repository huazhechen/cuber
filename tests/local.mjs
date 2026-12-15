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
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const p = await context.newPage();
  const errors = [];
  context.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  p.on("websocket", (ws) => errors.push(ws.url()));
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.on("console", (e) => {
    if (e.type() === "error") console.log(e.text().slice(0, 200));
  });
  p.setDefaultTimeout(8000);
  const go = async (mode) => {
    await p.goto(base + "?mode=" + mode);
    await p.locator(".viewport canvas:not(.caption-layer)").waitFor();
  };
  const text = (s) => p.getByText(s, { exact: true }).filter({ visible: true }).first();
  const tap = (s) => text(s).tap();
  const title = (s) => p.getByTitle(s, { exact: true }).tap();
  const shot = async (name) => {
    if (process.env.SHOTS) {
      await p.waitForTimeout(250);
      await p.screenshot({ path: process.env.SHOTS + "/" + name + ".png", scale: "css" });
    }
  };
  const saved = (key) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  await go("playground");
  await tap("训练中心");
  await text("十字训练").waitFor();
  await shot("tools");
  await tap("竞赛");
  for (const name of ["小方", "小明"]) {
    await p.getByLabel("选手昵称").fill(name);
    await tap("准备计时");
    for (let i = 0; i < 3; i++) await p.locator(".clock").tap();
    await p.locator("li").filter({ hasText: name }).waitFor();
  }
  assert.equal((await saved("race")).entries.length, 2);
  await shot("race");
  await tap("蓝牙");
  await text("GAN 智能魔方").waitFor();
  await tap("备份");
  const [file] = await Promise.all([p.waitForEvent("download"), tap("导出本地备份")]);
  await p.getByLabel("选择备份").setInputFiles(await file.path());
  await p.evaluate(() => localStorage.removeItem("race"));
  await tap("确认替换本机数据");
  await p.waitForFunction(() => !!localStorage.race);
  await p.waitForLoadState();
  await tap("训练中心");
  await tap("F2L 配对");
  await text("白底 F2L").waitFor();
  assert.equal((await saved("playground")).goal, "F2L");
  console.log("Local competition, file backup and drills passed");
  await go("algs");
  await title("下一张");
  await p.waitForFunction(() => !!localStorage["cfop.case"]);
  await go("helper");
  await tap("重置");
  await p.evaluate(() => {
    const map = JSON.parse(localStorage["helper-stickers"]);
    for (const [face, color, ids] of [
      ["U", "F", [8, 17, 26]],
      ["F", "D", [26, 23, 20]],
      ["D", "B", [20, 11, 2]],
      ["B", "U", [8, 5, 2]],
    ])
      for (const id of ids) map[face][id] = color;
    localStorage["helper-stickers"] = JSON.stringify(map);
  });
  await p.reload();
  await tap("求解");
  await tap("层先教学");
  await p.locator(".lessons li").first().waitFor();
  await shot("lesson");
  console.log("Offline worker and layer lesson passed");
  await go("director");
  await title("字幕与标注");
  await tap("从当前步添加");
  await p.getByLabel("字幕 1").fill("还原第一对");
  await p.getByLabel("标注方式").selectOption("arrow");
  await tap("完成");
  await p.locator(".caption-layer").waitFor();
  await shot("caption");
  await title("分享");
  const link = await p.locator("textarea").inputValue();
  assert.ok(link.startsWith("file:"));
  await p.goto(link);
  await p.locator(".caption-layer").waitFor();
  await p.waitForFunction(() => document.querySelector(".caption-layer").width > 300);
  await shot("replay");
  await tap("脚本");
  assert.equal(await p.locator("textarea").last().inputValue(), "RUR'U'~");
  await p.getByLabel("终点").fill("2");
  await tap("循环选段");
  await p.waitForFunction(() => document.querySelector('[aria-label="播放进度"]').value === "2");
  await p.waitForFunction(() => document.querySelector('[aria-label="播放进度"]').value === "1");
  await tap("脚本");
  p.once("dialog", (d) => d.accept());
  await tap("从这一步接手练习");
  await p.waitForURL("**?mode=playground");
  await p.waitForFunction(() => JSON.parse(localStorage.playground).scene.startsWith("x2"));
  assert.equal((await saved("playground")).history, "");
  assert.deepEqual(errors, []);
  console.log("Offline caption roundtrip and zero network requests passed");
} finally {
  await browser.close();
}
