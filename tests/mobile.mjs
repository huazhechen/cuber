import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--enable-unsafe-swiftshader"],
});
const url = pathToFileURL("offline/Cuber.html").href;
const errors = [];
try {
  for (const dpr of [3.1, 3]) {
    const ctx = await browser.newContext({
      viewport: { width: 393, height: 852 },
      deviceScaleFactor: dpr,
      hasTouch: true,
      isMobile: true,
      offline: true,
    });
    const p = await ctx.newPage();
    ctx.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    p.on("websocket", (ws) => errors.push(ws.url()));
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") console.log(e.text().slice(0, 160));
    });
    p.setDefaultTimeout(7000);
    for (const mode of dpr === 3.1
      ? [
          "playground",
          "helper",
          "director",
          "algs",
          "player&data=eyJvcmRlciI6MywiZHJhbWEiOnsic2NlbmUiOiJ4Ml4iLCJhY3Rpb24iOiJSVVInVSd+In19",
          "help",
        ]
      : ["playground"]) {
      await p.goto(mode === "playground" ? url : url + "?mode=" + mode);
      if (mode === "help") {
        await p.locator("h1").waitFor();
        continue;
      }
      await p.locator(".viewport canvas:not(.caption-layer)").waitFor();
      for (const [w, h] of [
        [393, 775],
        [393, 856],
        [856, 393],
        [360, 680],
      ]) {
        await p.setViewportSize({ width: w, height: h });
        await p.waitForFunction(() => {
          const c = document.querySelector(".viewport canvas:not(.caption-layer)");
          return c.width === 2 * c.clientWidth && c.height === 2 * c.clientHeight;
        });
        const bounds = await p.evaluate(() => {
          const c = document.querySelector(".viewport canvas:not(.caption-layer)");
          const panel = document.querySelector(".bottom-panel").getBoundingClientRect();
          const box = c.getBoundingClientRect();
          return [innerWidth, box.width, box.height, box.right, box.bottom, panel.left, panel.top];
        });
        const [screen, width, height, right, bottom, left, top] = bounds;
        assert.ok(
          screen === w &&
            width >= w - 344 &&
            height > 80 &&
            right <= w &&
            bottom <= h &&
            (right <= left + 1 || bottom <= top + 4),
          mode + " " + bounds,
        );
        if (process.env.SHOTS && w !== 360)
          await p.screenshot({
            path: process.env.SHOTS + "/mobile-" + mode.split("&")[0] + w + "-" + h + ".png",
            scale: "css",
          });
      }
      if (mode === "algs") {
        await p.setViewportSize({ width: 393, height: 852 });
        await p.locator(".open-cases").tap();
        await p.locator(".alg-layout button").filter({ hasText: "F2L" }).first().tap();
        const cards = p.locator(".alg-grid .pair-diagram");
        await cards.first().waitFor();
        assert.equal(await cards.count(), 41);
        const valid = await cards.evaluateAll((icons) =>
          icons.every((icon) => {
            const box = icon.viewBox.baseVal;
            const bounds = icon.getBBox();
            return (
              icon.querySelectorAll("path").length === 30 &&
              bounds.x > box.x &&
              bounds.y > box.y &&
              bounds.x + bounds.width < box.x + box.width &&
              bounds.y + bounds.height < box.y + box.height
            );
          }),
        );
        assert.ok(valid, "Every F2L icon should contain three faces and 27 stickers inside its viewBox");
        if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/f2l-library.png" });
        await p.locator(".alg-grid button").first().tap();
        await p.locator(".case-heading .pair-diagram").waitFor();
        if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/f2l-player.png" });
      }
      if (mode === "playground") {
        await p.getByTitle("菜单").tap();
        await p.getByTitle("关闭").tap();
      }
      console.log("Offline mobile", mode.split("&")[0], dpr);
    }
    await ctx.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
