import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || "/tmp/dragon-playwright/node_modules/playwright");

async function dispatchTouches(context, page, locator, offsets) {
  const bounds = await locator.boundingBox();
  assert.ok(bounds, "touch target must be visible");
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const session = await context.newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: offsets.map(([dx, dy], index) => ({ id: 30 + index, x: x + dx, y: y + dy }))
    });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

const server = spawn("python3", ["-m", "http.server", "4173", "--bind", "127.0.0.1"], {
  cwd: process.cwd(), stdio: "ignore"
});
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const response = await fetch("http://127.0.0.1:4173/");
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(250);
  }
  assert.equal(ready, true, "local game server did not start");

  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  // Seed only the first test state. Do not use addInitScript here: it runs on
  // every reload and would overwrite the 998/1498 threshold fixtures below.
  await page.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "498"));
  await page.reload({ waitUntil: "networkidle" });
  assert.match(await page.title(), /龙娘捏捏/);

  // Check common narrow phones and landscape orientation for horizontal overflow
  // and keep the primary touch controls comfortably reachable.
  for (const viewport of [
    { width: 320, height: 720 },
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 844, height: 390 }
  ]) {
    await page.setViewportSize(viewport);
    const layout = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      tap: (() => {
        const rect = document.querySelector("#squish-button").getBoundingClientRect();
        return { width: rect.width, height: rect.height, left: rect.left, right: rect.right };
      })(),
      start: (() => {
        const rect = document.querySelector("#start-button").getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      })()
    }));
    assert.ok(layout.documentWidth <= layout.viewportWidth,
      `horizontal overflow at ${viewport.width}x${viewport.height}: ${JSON.stringify(layout)}`);
    assert.ok(layout.tap.width >= 44 && layout.tap.height >= 44,
      "character touch target must remain at least 44x44 CSS pixels");
    assert.ok(layout.start.height >= 44,
      "round start button must remain at least 44 CSS pixels tall");
    assert.ok(layout.tap.left >= 0 && layout.tap.right <= layout.viewportWidth,
      "character touch target must remain inside the viewport");
  }
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator("#timer").innerText(), "30s");
  assert.equal(await page.locator("#squish-button").isDisabled(), true);

  await page.locator("#start-button").click();
  assert.equal(await page.locator("#squish-button").isDisabled(), false);
  await dispatchTouches(context, page, page.locator("#squish-button"), [[0, 0]]);
  assert.equal((await page.locator("#round-score").innerText()).trim(), "002");
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "500");

  // Keyboard activation must remain available immediately after a touch.
  await page.locator("#squish-button").focus();
  await page.keyboard.press("Enter");
  assert.equal((await page.locator("#round-score").innerText()).trim(), "004");
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "502");

  await page.locator("#squish-button").click({ button: "right" });
  assert.equal((await page.locator("#round-score").innerText()).trim(), "004", "right click must not score");

  // Two concurrent touch contacts must each produce exactly one +2 score.
  await dispatchTouches(context, page, page.locator("#squish-button"), [[-12, 0], [12, 0]]);
  assert.equal((await page.locator("#round-score").innerText()).trim(), "008");
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "506");
  assert.match(await page.locator('[data-reward="encourage"] .reward-state').innerText(), /已解锁/);

  await page.locator('[data-reward="encourage"]').click();
  assert.equal(await page.locator("#reward-dialog").evaluate(el => el.open), true);
  await page.locator("#reward-collection-action").click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator('[data-reward="encourage"]').click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);
  await page.locator("#reward-dialog-close").click();

  // Progress and collection changes must synchronize across same-origin tabs.
  const observer = await context.newPage();
  await observer.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await observer.locator('[data-reward="encourage"]').click();
  assert.match(await observer.locator("#reward-collection-action").innerText(), /已收藏/);
  await page.locator('[data-reward="encourage"]').click();
  await page.locator("#reward-collection-action").click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /收藏奖励资格/);
  await observer.waitForFunction(() =>
    document.querySelector("#reward-collection-action")?.textContent.includes("收藏奖励资格")
  );
  await page.locator("#reward-dialog-close").click();
  await observer.locator("#reward-dialog-close").click();

  await page.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "998"));
  await observer.waitForFunction(() =>
    document.querySelector("#total-score")?.textContent.replace(/[^0-9]/g, "") === "998"
  );
  await observer.close();

  // Exercise the 1,000-point unlock and ensure unfinished artwork is not faked.
  await page.reload({ waitUntil: "networkidle" });
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await dispatchTouches(context, page, page.locator("#squish-button"), [[0, 0]]);
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "1000");
  assert.match(await page.locator('[data-reward="standard"] .reward-state').innerText(), /已解锁/);
  await page.locator('[data-reward="standard"]').click();
  assert.match(await page.locator("#reward-dialog-artwork strong").innerText(), /高清正式插画制作中/);
  assert.equal(await page.locator("#reward-dialog-artwork img").count(), 0);
  await page.locator("#reward-dialog-close").click();

  // Exercise the 1,500-point special unlock with the same production-art guard.
  await page.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "1498"));
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await dispatchTouches(context, page, page.locator("#squish-button"), [[0, 0]]);
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "1500");
  assert.match(await page.locator('[data-reward="full"] .reward-state').innerText(), /已解锁/);
  await page.locator('[data-reward="full"]').click();
  assert.match(await page.locator("#reward-dialog-artwork strong").innerText(), /高清正式插画制作中/);
  assert.equal(await page.locator("#reward-dialog-artwork img").count(), 0);
  assert.deepEqual(pageErrors, [], "browser reported uncaught page errors");

  console.log("PASS: mobile Chromium — 30s round start, +2 touch scoring, secondary-button filtering, concurrent multi-touch, 500/1000/1500 unlocks, reward dialog, collection persistence, and no fake reward artwork.");
  await context.close();
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
