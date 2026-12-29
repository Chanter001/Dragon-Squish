import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || "/tmp/dragon-playwright/node_modules/playwright");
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
  assert.equal(ready, true, "local site server did not start");

  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  await mkdir("companion-experiment", { recursive: true });
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.addInitScript(() => { if (localStorage.getItem("dragon-squish-total-v1") === null) localStorage.setItem("dragon-squish-total-v1", "498"); });
  await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  assert.match(await page.title(), /龙娘捏捏/);
  assert.equal(await page.locator("#squish-button").isDisabled(), true, "tap must be disabled before a round starts");
  assert.equal(await page.locator("#timer").innerText(), "30s");
  await page.locator("#start-button").click();
  assert.equal(await page.locator("#squish-button").isDisabled(), false, "tap must enable after starting");

  // Reward cards must support both keyboard activation keys, not just pointer clicks.
  const lockedReward = page.locator('[data-reward="standard"]');
  await lockedReward.focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#reward-dialog").evaluate(el => el.open), true, "Enter must open a focused reward card");
  assert.equal(await page.locator("#reward-collection-action").isHidden(), true, "locked rewards cannot be collected");
  await page.locator("#reward-dialog-close").click();
  await lockedReward.focus();
  await page.keyboard.press("Space");
  assert.equal(await page.locator("#reward-dialog").evaluate(el => el.open), true, "Space must open a focused reward card");
  await page.locator("#reward-dialog-close").click();

  await page.evaluate(() => {
    window.__tapEvents = [];
    const target = document.querySelector("#squish-button");
    for (const type of ["pointerdown", "pointerup", "touchstart", "touchend", "click"]) {
      target.addEventListener(type, event => window.__tapEvents.push({
        type, pointerType: event.pointerType || null, pointerId: event.pointerId ?? null,
        detail: event.detail ?? null, isTrusted: event.isTrusted
      }), true);
    }
  });
  await page.locator("#squish-button").tap();
  console.log("After first physical tap:", JSON.stringify(await page.evaluate(() => ({
    score: document.querySelector("#round-score").textContent,
    events: window.__tapEvents
  }))));
  await page.locator("#squish-button").tap();
  console.log("After second physical tap:", JSON.stringify(await page.evaluate(() => ({
    score: document.querySelector("#round-score").textContent,
    events: window.__tapEvents
  }))));
  assert.equal((await page.locator("#round-score").innerText()).trim(), "004");

  // Secondary mouse buttons must not trigger a squeeze.
  await page.locator("#squish-button").click({ button: "right" });
  assert.equal((await page.locator("#round-score").innerText()).trim(), "004", "right-click must not add points");

  // Exercise two simultaneous physical touch points in mobile Chromium.
  const tapBox = await page.locator("#squish-button").boundingBox();
  const touchSession = await context.newCDPSession(page);
  const touchX = tapBox.x + tapBox.width / 2;
  const touchY = tapBox.y + tapBox.height / 2;
  await touchSession.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { id: 11, x: touchX - 12, y: touchY },
      { id: 12, x: touchX + 12, y: touchY }
    ]
  });
  await touchSession.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touchSession.detach();
  assert.equal((await page.locator("#round-score").innerText()).trim(), "008", "two simultaneous touches must each add exactly two points");
  assert.match(await page.locator("#total-score").innerText(), /506/);
  assert.match(await page.locator('[data-reward="encourage"] .reward-state').innerText(), /已解锁/);
  await page.locator('[data-reward="encourage"]').click();
  assert.equal(await page.locator("#reward-dialog").evaluate(el => el.open), true);
  await page.screenshot({ path: "companion-experiment/mobile-500-encouragement-reward.png", fullPage: true });
  await page.locator("#reward-dialog-close").click();

  // Verify the real UI persists both score and a collected reward across reloads.
  await page.locator('[data-reward="encourage"]').click();
  await page.locator("#reward-collection-action").click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);
  await page.waitForFunction(expected => JSON.stringify(JSON.parse(localStorage.getItem("dragon-squish-collection-v1") || "[]")) === JSON.stringify(expected), ["encourage"]);
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem("dragon-squish-collection-v1") || "[]")),
    ["encourage"]
  );
  await page.reload({ waitUntil: "networkidle" });
  assert.match((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), /506/);
  await page.locator('[data-reward="encourage"]').click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);

  // A second tab must synchronize score and collection changes through storage events.
  const mirror = await context.newPage();
  await mirror.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await mirror.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "508"));
  await page.waitForFunction(() => document.querySelector("#total-score")?.textContent?.replace(/[^0-9]/g, "") === "508");
  await mirror.evaluate(() => localStorage.setItem("dragon-squish-collection-v1", "[]"));
  await page.waitForFunction(() => document.querySelector("#reward-collection-action")?.textContent?.includes("收藏奖励资格"));
  await mirror.evaluate(() => localStorage.setItem("dragon-squish-collection-v1", JSON.stringify(["encourage"])));
  await page.waitForFunction(() => document.querySelector("#reward-collection-action")?.textContent?.includes("已收藏"));
  await mirror.close();
  await page.locator("#reward-dialog-close").click();

  await page.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "998"));
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#squish-button").tap();
  await page.locator("#squish-button").tap();
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "1002");
  assert.match(await page.locator('[data-reward="standard"] .reward-state').innerText(), /已解锁/);
  await page.locator('[data-reward="standard"]').click();
  await page.screenshot({ path: "companion-experiment/mobile-standard-reward-dialog.png", fullPage: true });
  assert.match(await page.locator("#reward-dialog-artwork strong").innerText(), /高清正式插画制作中/);
  assert.equal(await page.locator("#reward-dialog-artwork img").count(), 0, "unfinished standard artwork must not show a fake image");
  assert.match(await page.locator("#reward-dialog-artwork small").innerText(), /正式高清插画完成后/);
  await page.locator("#reward-collection-action").click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);
  await page.waitForFunction(expected => JSON.stringify(JSON.parse(localStorage.getItem("dragon-squish-collection-v1") || "[]")) === JSON.stringify(expected), ["encourage", "standard"]);
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem("dragon-squish-collection-v1") || "[]")),
    ["encourage", "standard"]
  );
  await page.reload({ waitUntil: "networkidle" });
  await page.locator('[data-reward="standard"]').click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);
  await page.locator("#reward-dialog-close").click();

  await page.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "1498"));
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#squish-button").tap();
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "1500");
  assert.match(await page.locator('[data-reward="full"] .reward-state').innerText(), /已解锁/);
  await page.locator('[data-reward="full"]').click();
  assert.equal(await page.locator("#reward-dialog").evaluate(el => el.open), true);
  await page.screenshot({ path: "companion-experiment/mobile-1500-special-reward-dialog.png", fullPage: true });
  assert.match(await page.locator("#reward-dialog-artwork strong").innerText(), /高清正式插画制作中/);
  assert.equal(await page.locator("#reward-dialog-artwork img").count(), 0, "unfinished special artwork must not show a fake image");
  assert.match(await page.locator("#reward-dialog-artwork small").innerText(), /正式高清插画完成后/);
  await page.locator("#reward-dialog-close").click();
  await page.locator('[data-reward="full"]').click();
  await page.locator("#reward-collection-action").click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);
  await page.waitForFunction(expected => JSON.stringify(JSON.parse(localStorage.getItem("dragon-squish-collection-v1") || "[]")) === JSON.stringify(expected), ["encourage", "standard", "full"]);
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem("dragon-squish-collection-v1") || "[]")),
    ["encourage", "standard", "full"]
  );
  await page.reload({ waitUntil: "networkidle" });
  await page.locator('[data-reward="full"]').click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);
  await page.locator("#reward-dialog-close").click();

  await page.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "0"));
  await page.reload({ waitUntil: "networkidle" });
  await page.clock.install();
  await page.locator("#start-button").click();
  await page.clock.fastForward(30_200);
  await page.waitForFunction(() => document.querySelector("#timer")?.textContent?.includes("0"));
  assert.equal(await page.locator("#squish-button").isDisabled(), true, "tap must disable after the 30-second round");
  assert.match(await page.locator("#start-button").innerText(), /再来一局/);
  assert.deepEqual(pageErrors, [], "browser console reported uncaught page errors");
  await page.screenshot({ path: "companion-experiment/mobile-round-complete.png", fullPage: true });

  console.log("PASS: mobile Chromium smoke test — page load, 30s round start/end, +2 tap scoring, 500/1000/1500 unlocks, reward dialogs, all reward collection persistence, cross-tab score/collection sync, secondary-button filtering, no uncaught page errors.");
  await context.close();
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
