import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

  // Until all pivots and placeholder artwork are approved, production must
  // retain the complete master portrait and must not mount any loose fragments.
  await page.waitForFunction(() => {
    const layers = document.querySelectorAll("#character .portrait-bone-layer");
    const master = document.querySelector("#character .dragon-portrait");
    return layers.length === 0 && master?.hidden === false;
  }, { timeout: 15000 });
  const rigState = await page.evaluate(() => ({
    count: document.querySelectorAll("#character .portrait-bone-layer").length,
    masterHidden: document.querySelector("#character .dragon-portrait")?.hidden === true,
    hasLayeredClass: document.querySelector("#character")?.classList.contains("has-layered-portrait")
  }));
  assert.equal(rigState.count, 0, "unreviewed 35-layer rig must not mount");
  assert.equal(rigState.masterHidden, false, "complete master portrait remains visible");
  assert.equal(rigState.hasLayeredClass, false, "fallback must not claim layered portrait mode");
  const masterImage = await page.evaluate(() => {
    const image = document.querySelector("#character .dragon-portrait");
    return {
      complete: image?.complete === true,
      naturalWidth: image?.naturalWidth ?? 0,
      naturalHeight: image?.naturalHeight ?? 0,
      visible: !!image && getComputedStyle(image).display !== "none" && getComputedStyle(image).visibility !== "hidden",
      source: image?.getAttribute("src") ?? ""
    };
  });
  assert.deepEqual(masterImage, {
    complete: true,
    naturalWidth: 1254,
    naturalHeight: 1254,
    visible: true,
    source: "./assets/银白龙姬与云灵伙伴(2).png"
  }, "the full-resolution approved master portrait must decode and remain visible");
  console.log("PASS: safe master portrait decoded at 1254x1254; unreviewed rig withheld");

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
  const portraitAfterTap = await page.evaluate(() => ({
    layers: document.querySelectorAll("#character .portrait-bone-layer").length,
    masterHidden: document.querySelector("#character .dragon-portrait")?.hidden === true,
    layered: document.querySelector("#character")?.classList.contains("has-layered-portrait")
  }));
  assert.deepEqual(portraitAfterTap, { layers: 0, masterHidden: false, layered: false },
    "tapping in safe mode must never expose or hide any unreviewed fragments");
  assert.match(await page.locator("#progress-caption").innerText(), /普通版龙姬.*还差 500 分.*约 250 次点击/);

  // Keyboard activation must remain available immediately after a touch.
  await page.locator("#squish-button").focus();
  await page.keyboard.press("Enter");
  assert.equal((await page.locator("#round-score").innerText()).trim(), "004");
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "502");
  assert.match(await page.locator("#progress-caption").innerText(), /普通版龙姬.*还差 498 分.*约 249 次点击/);

  await page.locator("#squish-button").click({ button: "right" });
  assert.equal((await page.locator("#round-score").innerText()).trim(), "004", "right click must not score");

  // Two concurrent touch contacts must each produce exactly one +2 score.
  await dispatchTouches(context, page, page.locator("#squish-button"), [[-12, 0], [12, 0]]);
  assert.equal((await page.locator("#round-score").innerText()).trim(), "008");
  assert.match(await page.locator("#combo-indicator").innerText(), /连击 ×[3-9]\d*/);
  await dispatchTouches(context, page, page.locator("#squish-button"), [[0, 0]]);
  assert.equal((await page.locator("#round-score").innerText()).trim(), "010");
  assert.match(await page.locator("#combo-indicator").innerText(), /连击升温 ×5/);
  assert.equal(await page.locator("#combo-indicator").evaluate(el => el.classList.contains("combo-hot")), true);
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "508");
  assert.match(await page.locator('[data-reward="encourage"] .reward-state').innerText(), /已解锁/);

  await page.locator('[data-reward="encourage"]').click();
  assert.equal(await page.locator("#reward-dialog").evaluate(el => el.open), true);
  await page.locator("#reward-collection-action").click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);
  assert.equal(await page.locator("#saved-collection-count").innerText(), "1 项");
  assert.match(await page.locator("[data-saved-reward=\"encourage\"]").innerText(), /再接再厉[\s\S]*阶段鼓励/);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator('[data-reward="encourage"]').click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /已收藏/);
  assert.equal(await page.locator("#saved-collection-count").innerText(), "1 项", "saved reward should survive reload");
  await page.locator("#reward-dialog-close").click();
  await page.locator("#saved-collection-list [data-saved-reward]").click();
  assert.equal(await page.locator("#reward-dialog").evaluate(el => el.open), true, "saved reward card should reopen reward details");
  await page.locator("#reward-dialog-close").click();
  await page.locator('[data-reward="encourage"]').click();
  await page.locator("#reward-dialog-close").click();

  // Progress and collection changes must synchronize across same-origin tabs.
  const observer = await context.newPage();
  await observer.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await observer.locator('[data-reward="encourage"]').click();
  assert.match(await observer.locator("#reward-collection-action").innerText(), /已收藏/);
  await page.locator('[data-reward="encourage"]').click();
  await page.locator("#reward-collection-action").click();
  assert.match(await page.locator("#reward-collection-action").innerText(), /收藏奖励资格/);
  assert.equal(await page.locator("#saved-collection-count").innerText(), "0 项", "removing a saved reward should empty the gallery");
  assert.match(await page.locator(".saved-collection-empty").innerText(), /解锁并收藏奖励后/);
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

  // Reload once so this tab's in-memory score matches the threshold fixture.
  // A long smoke run may also have ended the previous round and opened its result dialog.
  await page.reload({ waitUntil: "networkidle" });
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "998");
  if (await page.locator("#round-result-dialog").evaluate(el => el.open)) {
    await page.locator("#round-result-close").click();
  }
  await page.locator("#start-button").click();
  assert.equal(await page.locator("#squish-button").isDisabled(), false, "threshold round should start before tapping");
  // This threshold fixture validates the reward transition, not the CDP touch transport
  // (which is already exercised repeatedly above). Use a trusted browser click here.
  await page.locator("#squish-button").click();
  assert.equal((await page.locator("#round-score").innerText()).trim(), "002");
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "1000");
  assert.match(await page.locator('[data-reward="standard"] .reward-state').innerText(), /已解锁/);
  await page.locator('[data-reward="standard"]').click();
  await page.waitForFunction(() => {
    const image = document.querySelector("#reward-dialog-artwork img");
    return image?.complete && image.naturalWidth > 0 && image.naturalHeight > 0;
  }, { timeout: 10000 });
  const standardArtwork = await page.locator("#reward-dialog-artwork img").evaluate(img => ({
    alt: img.alt, width: img.naturalWidth, height: img.naturalHeight, src: img.currentSrc
  }));
  assert.match(standardArtwork.alt, /普通版龙姬奖励插画/);
  assert.ok(standardArtwork.width > 300 && standardArtwork.height > 400,
    "1,000-point reward artwork must render at usable resolution");
  assert.match(standardArtwork.src, /^data:image\/webp;base64,/);
  await page.locator("#reward-dialog-close").click();

  // Exercise the 1,500-point special unlock with the same production-art guard.
  await page.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "1498"));
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.locator("#squish-button").click();
  assert.equal((await page.locator("#round-score").innerText()).trim(), "002");
  assert.equal((await page.locator("#total-score").innerText()).replace(/[^0-9]/g, ""), "1500");
  assert.match(await page.locator('[data-reward="full"] .reward-state').innerText(), /已解锁/);
  await page.locator('[data-reward="full"]').click();
  await page.waitForFunction(() => {
    const image = document.querySelector("#reward-dialog-artwork img");
    return image?.complete && image.naturalWidth > 0 && image.naturalHeight > 0;
  }, { timeout: 10000 });
  const fullArtwork = await page.locator("#reward-dialog-artwork img").evaluate(img => ({
    alt: img.alt, width: img.naturalWidth, height: img.naturalHeight, src: img.currentSrc
  }));
  assert.match(fullArtwork.alt, /华丽版龙姬奖励插画/);
  assert.ok(fullArtwork.width > 300 && fullArtwork.height > 400,
    "1,000-point reward artwork must render at usable resolution");
  assert.ok(fullArtwork.src.startsWith("data:image/webp;base64,"));
  assert.deepEqual(pageErrors, [], "browser reported uncaught page errors");

  // Verify the real 30-second deadline path without waiting half a minute:
  // advance only this page's clock, let the production interval settle, then
  // prove that the expired round rejects further input and can restart cleanly.
  await page.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "0"));
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("#start-button").click();
  await page.evaluate(() => {
    window.__dragonOriginalDateNow = Date.now;
    const startedAt = Date.now();
    Date.now = () => startedAt + 30001;
  });
  await page.waitForFunction(() => document.querySelector("#squish-button")?.disabled === true, { timeout: 1500 });
  assert.equal(await page.locator("#timer").innerText(), "0s", "expired round must display zero seconds");
  assert.equal((await page.locator("#round-score").innerText()).trim(), "000", "empty expired round must settle at zero");
  await page.evaluate(() => {
    if (window.__dragonOriginalDateNow) Date.now = window.__dragonOriginalDateNow;
    delete window.__dragonOriginalDateNow;
  });
  assert.equal(await page.locator("#round-result-dialog").evaluate(el => el.open), true, "round expiry must show the result dialog");
  await page.locator("#round-result-restart").click();
  assert.equal(await page.locator("#round-result-dialog").evaluate(el => el.open), false, "restart action must close the result dialog");
  assert.equal(await page.locator("#squish-button").isDisabled(), false, "a fresh round must be startable after expiry");
  await dispatchTouches(context, page, page.locator("#squish-button"), [[0, 0]]);
  assert.equal((await page.locator("#round-score").innerText()).trim(), "002", "new round must accept taps normally");
  await page.evaluate(() => localStorage.setItem("dragon-squish-total-v1", "0"));
  await page.reload({ waitUntil: "networkidle" });

  // Exercise the portrait workbench in Chromium, including history, solo view and a real ZIP download.
  const workbench = await context.newPage();
  const workbenchErrors = [];
  workbench.on("pageerror", error => workbenchErrors.push(error.message));
  await workbench.goto("http://127.0.0.1:4173/tools/portrait-layer-workbench.html", { waitUntil: "networkidle" });
  await workbench.locator("#status").waitFor({ state: "visible" });
  await workbench.waitForFunction(() => document.querySelector("#status")?.textContent.includes("原图已载入"));
  assert.equal(await workbench.locator("#undo").isDisabled(), true);
  assert.equal(await workbench.locator("#redo").isDisabled(), true);

  const layerCanvas = workbench.locator("#canvas");
  const fitWidth = await layerCanvas.evaluate(el => el.getBoundingClientRect().width);
  await workbench.locator("#zoomRange").fill("180");
  assert.equal(await workbench.locator("#zoomLevel").innerText(), "180%");
  const enlargedWidth = await layerCanvas.evaluate(el => el.getBoundingClientRect().width);
  assert.ok(enlargedWidth > fitWidth * 1.7, "zoom control must enlarge the actual drawing canvas");
  await workbench.locator("#zoomIn").click();
  assert.equal(await workbench.locator("#zoomLevel").innerText(), "190%");
  await workbench.locator("#resetView").click();
  assert.equal(await workbench.locator("#zoomLevel").innerText(), "100%");

  // Brush and eraser must change the exported alpha mask, not only the preview.
  const brushPoint = await workbench.evaluate(() => {
    const probe = document.createElement("canvas");
    probe.width = source.naturalWidth; probe.height = source.naturalHeight;
    const pctx = probe.getContext("2d"); pctx.drawImage(source, 0, 0);
    const pixels = pctx.getImageData(0, 0, probe.width, probe.height).data;
    let best = null, bestDistance = Infinity;
    for (let y = 80; y < 1170; y += 3) for (let x = 80; x < 1170; x += 3) {
      if (pixels[(y * probe.width + x) * 4 + 3] > 200) {
        const distance = (x - 627) ** 2 + (y - 627) ** 2;
        if (distance < bestDistance) { best = [x, y]; bestDistance = distance; }
      }
    }
    return best;
  });
  assert.ok(brushPoint, "source image must contain an opaque pixel for mask editing test");
  // Use a trusted locator click at the exact source-image point.
  // Playwright scrolls the canvas into view and handles viewport coordinates.
  const brushSize = await layerCanvas.evaluate(el => ({ width: el.clientWidth, height: el.clientHeight }));
  const brushPosition = { x: brushPoint[0] * brushSize.width / 1254, y: brushPoint[1] * brushSize.height / 1254 };
  await workbench.locator("#toolBrush").click();
  await workbench.locator("#brushSize").evaluate(el => { el.value = "12"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await layerCanvas.click({ position: brushPosition });
  const brushDiagnostics = await workbench.evaluate(([x, y]) => {
    const strokes = state.root.brushStrokes || [];
    const mask = document.createElement("canvas"); mask.width = W; mask.height = H;
    const m = mask.getContext("2d");
    for (const stroke of strokes) {
      m.globalCompositeOperation = stroke.mode === "erase" ? "destination-out" : "source-over";
      m.strokeStyle = "#fff"; m.fillStyle = "#fff"; m.lineWidth = stroke.radius * 2;
      m.lineCap = "round"; m.lineJoin = "round"; m.beginPath();
      stroke.points.forEach((p, i) => i ? m.lineTo(...p) : m.moveTo(...p));
      if (stroke.points.length === 1) { m.beginPath(); m.arc(...stroke.points[0], stroke.radius, 0, Math.PI * 2); m.fill(); }
      else m.stroke();
    }
    const maskPixel = m.getImageData(x, y, 1, 1).data;
    const output = layerCanvas("root").getContext("2d").getImageData(x, y, 1, 1).data;
    return { tool, current, strokeCount: strokes.length, strokes: strokes.map(st => ({mode:st.mode,radius:st.radius,points:st.points})), maskAlpha:maskPixel[3], outputAlpha:output[3], brushPoint:[x,y], rect: (() => { const r=canvas.getBoundingClientRect(); return {left:r.left,top:r.top,width:r.width,height:r.height}; })() };
  }, brushPoint);
  assert.ok(brushDiagnostics.outputAlpha > 0, "paint brush stroke must appear in exported layer alpha; diagnostics: " + JSON.stringify(brushDiagnostics));
  await workbench.locator("#toolEraser").click();
  await layerCanvas.click({ position: brushPosition });
  const erasedAlpha = await workbench.evaluate(([x, y]) =>
    layerCanvas("root").getContext("2d").getImageData(x, y, 1, 1).data[3], brushPoint);
  assert.equal(erasedAlpha, 0, "eraser stroke must remove pixels from exported layer alpha");
  await workbench.locator("#undo").click();
  const restoredAlpha = await workbench.evaluate(([x, y]) =>
    layerCanvas("root").getContext("2d").getImageData(x, y, 1, 1).data[3], brushPoint);
  assert.ok(restoredAlpha > 0, "undo must restore the erased brush mask");

  // A second touch must never append points to or terminate another pointer's stroke.
  const pointerOwnership = await workbench.evaluate(([x, y]) => {
    setTool("paint");
    const rect = canvas.getBoundingClientRect();
    const client = (px, py) => ({
      clientX: rect.left + px * rect.width / W,
      clientY: rect.top + py * rect.height / H
    });
    const dispatch = (type, pointerId, px, py) => canvas.dispatchEvent(new PointerEvent(type, {
      ...client(px, py), pointerId, pointerType: "touch", bubbles: true
    }));
    dispatch("pointerdown", 41, x, y);
    dispatch("pointermove", 42, x + 20, y + 20);
    const unrelatedMovePoints = activeStroke.points.length;
    dispatch("pointerup", 42, x + 20, y + 20);
    const survivedUnrelatedUp = !!activeStroke;
    dispatch("pointermove", 41, x + 10, y + 10);
    const ownedMovePoints = activeStroke.points.length;
    dispatch("pointerup", 41, x + 10, y + 10);
    return { unrelatedMovePoints, survivedUnrelatedUp, ownedMovePoints, finished: activeStroke === null };
  }, brushPoint);
  assert.equal(pointerOwnership.unrelatedMovePoints, 1, "unrelated pointer must not append brush points");
  assert.equal(pointerOwnership.survivedUnrelatedUp, true, "unrelated pointer must not finish active stroke");
  assert.equal(pointerOwnership.ownedMovePoints, 2, "owning pointer must append brush points");
  assert.equal(pointerOwnership.finished, true, "owning pointer must finish its brush stroke");

  await workbench.locator("#auditLayer").click();
  assert.match(await workbench.locator("#status").innerText(), /root：可见像素 .*范围 .*位置/);
  await workbench.locator("#previewLayer").click();
  assert.equal(await workbench.locator("#previewLayer").getAttribute("aria-pressed"), "true");
  const previewAlpha = await workbench.evaluate(([x, y]) => canvas.getContext("2d").getImageData(x, y, 1, 1).data[3], brushPoint);
  assert.ok(previewAlpha > 0, "extracted-layer preview must display the real transparent PNG pixels");
  await workbench.locator("#previewLayer").click();
  assert.equal(await workbench.locator("#previewLayer").getAttribute("aria-pressed"), "false");
  await workbench.locator("#toolPolygon").click();

  await layerCanvas.click({ position: { x: 90, y: 90 } });
  await layerCanvas.click({ position: { x: 180, y: 90 } });
  await layerCanvas.click({ position: { x: 130, y: 180 } });
  assert.equal(await workbench.locator("#undo").isDisabled(), false);
  await workbench.locator("#undo").click();
  assert.equal(await workbench.locator("#redo").isDisabled(), false);
  await workbench.locator("#redo").click();
  await workbench.locator("#finish").click();
  assert.match(await workbench.locator("#status").innerText(), /选区已保存/);

  // Exercise the actual keyboard shortcuts in Chromium, not only source assertions.
  assert.equal(await workbench.evaluate(() => state.root.polygons.length), 1);
  await workbench.keyboard.press("Control+z");
  assert.equal(await workbench.evaluate(() => state.root.polygons.length), 0,
    "Ctrl+Z must undo the polygon commit");
  assert.equal(await workbench.evaluate(() => draft.length), 3,
    "undoing a polygon commit must restore its editable draft");
  await workbench.keyboard.press("Control+y");
  assert.equal(await workbench.evaluate(() => state.root.polygons.length), 1,
    "Ctrl+Y must redo the polygon commit");
  assert.equal(await workbench.evaluate(() => draft.length), 0);

  await layerCanvas.click({ position: { x: 220, y: 220 } });
  assert.equal(await workbench.evaluate(() => draft.length), 1);
  await workbench.keyboard.press("Escape");
  assert.equal(await workbench.evaluate(() => draft.length), 0,
    "Escape must cancel an unfinished polygon");
  assert.equal(await workbench.evaluate(() => state.root.polygons.length), 1,
    "Escape must not alter the committed polygon");

  await workbench.locator("#pivotX").focus();
  await workbench.keyboard.press("Control+z");
  assert.equal(await workbench.evaluate(() => state.root.polygons.length), 1,
    "keyboard shortcuts must not intercept Ctrl+Z while a form field is focused");
  await workbench.locator("#canvas").click({ position: { x: 240, y: 240 } });

  await workbench.locator("#solo").click();
  assert.equal(await workbench.locator("#solo").innerText(), "显示全部骨骼");
  await workbench.locator("#solo").click();
  assert.equal(await workbench.locator("#solo").innerText(), "仅看当前骨骼");

  await workbench.locator("#clear").click();
  await workbench.locator("#undo").click();
  assert.match(await workbench.locator("#status").innerText(), /root/);

  // Composite review must refuse incomplete rigs instead of presenting a misleading partial character.
  await workbench.locator("#previewComposite").click();
  assert.match(await workbench.locator("#status").innerText(), /尚缺少 34 个骨骼选区/);
  await workbench.locator("#auditComposite").click();
  assert.match(await workbench.locator("#status").innerText(), /尚缺少 34 个骨骼选区/);
  const downloadDir = mkdtempSync(join(tmpdir(), "dragon-squish-zip-"));
  try {
    const downloadPromise = workbench.waitForEvent("download");
    await workbench.locator("#exportAll").click();
    const download = await downloadPromise;
    const zipPath = join(downloadDir, "portrait-layers.zip");
    await download.saveAs(zipPath);
    const verify = spawnSync("python3", ["-c", `
import json, sys, zipfile, struct
path = sys.argv[1]
with zipfile.ZipFile(path) as archive:
    assert archive.testzip() is None, "ZIP CRC validation failed"
    names = set(archive.namelist())
    required = {"portrait-layers/root.png", "portrait-layer-work.json", "README-layer-review.txt"}
    assert required.issubset(names), f"missing ZIP entries: {required - names}"
    assert "portrait-layers.json" not in names, "incomplete project must not include production manifest"
    png = archive.read("portrait-layers/root.png")
    assert png[:8] == b"\\x89PNG\\r\\n\\x1a\\n", "layer is not a PNG"
    width, height = struct.unpack(">II", png[16:24])
    assert (width, height) == (1254, 1254), f"unexpected PNG dimensions: {width}x{height}"
    project = json.loads(archive.read("portrait-layer-work.json"))
    assert len(project["bones"]) == 35, "project JSON must contain all 35 bones"
    assert len(project["bones"]["root"]["polygons"]) == 1, "root polygon missing from saved project"
    assert len(project["bones"]["root"]["brushStrokes"]) >= 1, "brush stroke missing from saved project JSON"
print("ZIP verified: CRC, PNG signature/dimensions, project JSON, README and manifest gate")
`, zipPath], { encoding: "utf8" });
    assert.equal(verify.status, 0, verify.stderr || verify.stdout);
    assert.match(await workbench.locator("#status").innerText(), /ZIP 已生成/);
  } finally {
    rmSync(downloadDir, { recursive: true, force: true });
  }

  // Verify the actual exported PNG contains only masked source pixels, including transparent exterior pixels.
  const maskProbe = await workbench.evaluate(() => {
    const probe = document.createElement("canvas");
    probe.width = W; probe.height = H;
    const pctx = probe.getContext("2d");
    pctx.drawImage(source, 0, 0, W, H);
    const pixels = pctx.getImageData(0, 0, W, H).data;
    for (let y = 100; y < H - 100; y += 7) {
      for (let x = 100; x < W - 100; x += 7) {
        if (pixels[(y * W + x) * 4 + 3] > 200 &&
            pixels[(y * W + x + 30) * 4 + 3] > 0) {
          state.root.polygons = [[[x-5,y-5],[x+5,y-5],[x+5,y+5],[x-5,y+5]]];
          state.root.brushStrokes = [];
          return {x,y};
        }
      }
    }
    return null;
  });
  assert.ok(maskProbe, "must find an opaque source pixel and a nearby exterior probe");
  const maskDownloadDir = mkdtempSync(join(tmpdir(), "dragon-squish-mask-png-"));
  try {
    const maskDownloadPromise = workbench.waitForEvent("download");
    await workbench.locator("#exportAll").click();
    const maskDownload = await maskDownloadPromise;
    const maskZipPath = join(maskDownloadDir, "masked-layer.zip");
    await maskDownload.saveAs(maskZipPath);
    const singleDownloadPromise = workbench.waitForEvent("download");
    await workbench.locator("#export").click();
    const singleDownload = await singleDownloadPromise;
    const singlePngPath = join(maskDownloadDir, "root-single.png");
    await singleDownload.saveAs(singlePngPath);
    const maskVerify = spawnSync("python3", ["-c", `
import struct, sys, zipfile, zlib
path, single_path, x, y = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
with zipfile.ZipFile(path) as archive:
    assert archive.testzip() is None, "masked PNG ZIP CRC validation failed"
    data = archive.read("portrait-layers/root.png")
assert data == open(single_path, "rb").read(), "single-layer PNG and ZIP PNG must be byte-identical"
assert data[:8] == b"\\x89PNG\\r\\n\\x1a\\n", "masked export is not PNG"
width, height = struct.unpack(">II", data[16:24])
assert (width, height) == (1254, 1254), "masked PNG dimensions mismatch"
pos = 8
compressed = bytearray()
while pos < len(data):
    length = struct.unpack(">I", data[pos:pos+4])[0]
    kind = data[pos+4:pos+8]
    chunk = data[pos+8:pos+8+length]
    if kind == b"IDAT": compressed.extend(chunk)
    pos += 12 + length
    if kind == b"IEND": break
raw = zlib.decompress(compressed)
channels = 4
assert data[25] == 6, "expected browser RGBA PNG with alpha channel"
stride = width * channels
rows = []
offset = 0
previous = bytearray(stride)
for _ in range(height):
    filt = raw[offset]; offset += 1
    scan = bytearray(raw[offset:offset+stride]); offset += stride
    for i in range(stride):
        left = scan[i-channels] if i >= channels else 0
        up = previous[i]
        upper_left = previous[i-channels] if i >= channels else 0
        if filt == 1: scan[i] = (scan[i] + left) & 255
        elif filt == 2: scan[i] = (scan[i] + up) & 255
        elif filt == 3: scan[i] = (scan[i] + ((left+up)//2)) & 255
        elif filt == 4:
            p = left + up - upper_left
            pa, pb, pc = abs(p-left), abs(p-up), abs(p-upper_left)
            predictor = left if pa <= pb and pa <= pc else up if pb <= pc else upper_left
            scan[i] = (scan[i] + predictor) & 255
        elif filt != 0: raise AssertionError("unsupported PNG filter")
    rows.append(scan)
    previous = scan
inside_alpha = rows[y][x*4+3]
outside_alpha = rows[y][(x+30)*4+3]
assert inside_alpha > 0, "selected source pixel must remain visible"
assert outside_alpha == 0, "pixels outside the polygon must be transparent"
assert sum(1 for row in rows for i in range(3, len(row), 4) if row[i]) < width*height//2, "export must not contain the full source image"
print("Masked PNG verified: selected source pixels retained, exterior transparent, no full-image leakage")
`, maskZipPath, singlePngPath, String(maskProbe.x), String(maskProbe.y)], { encoding: "utf8" });
    assert.equal(maskVerify.status, 0, maskVerify.stderr || maskVerify.stdout);
  } finally {
    rmSync(maskDownloadDir, { recursive: true, force: true });
  }

  // Validate the workbench's all-or-nothing import behavior with real file inputs.
  const boneNames = [
    "root","pelvis","spine","chest","neck","head","ear-left","ear-right","horn-left","horn-right",
    "hair-back","hair-side-left","hair-side-right","hair-bang-left","hair-bang-right",
    "arm-left","forearm-left","hand-left","arm-right","forearm-right","hand-right",
    "leg-left","shin-left","foot-left","leg-right","shin-right","foot-right",
    "tail-base","tail-mid","tail-tip","wing-left","wing-right","skirt-left","skirt-right","companion"
  ];
  const validProject = { width: 1254, height: 1254, source: "approved-master", bones: {} };
  boneNames.forEach((name, index) => {
    validProject.bones[name] = {
      polygons: name === "root" ? [[[10,10],[40,10],[25,40]]] : [],
      pivotX: 627, pivotY: 627, zIndex: index
    };
  });
  const importDir = mkdtempSync(join(tmpdir(), "dragon-squish-import-"));
  try {
    const validPath = join(importDir, "valid.json");
    writeFileSync(validPath, JSON.stringify(validProject));
    await workbench.locator("#import").setInputFiles(validPath);
    await workbench.waitForFunction(() => document.querySelector("#status")?.textContent.includes("35 个骨骼"));
    assert.equal(await workbench.locator("#undo").isDisabled(), true, "successful import must reset history");

    const invalidProject = structuredClone(validProject);
    invalidProject.bones.companion.zIndex = invalidProject.bones.root.zIndex;
    const invalidPath = join(importDir, "invalid-duplicate-z.json");
    writeFileSync(invalidPath, JSON.stringify(invalidProject));
    await workbench.locator("#import").setInputFiles(invalidPath);
    await workbench.waitForFunction(() => document.querySelector("#status")?.textContent.includes("导入失败，原工作进度未更改：Z 顺序重复"));
    assert.match(await workbench.locator("#status").innerText(), /导入失败，原工作进度未更改：Z 顺序重复/);
    assert.equal(await workbench.locator("#undo").isDisabled(), true,
      "rejected import must preserve the pre-import history state");
    assert.equal(await workbench.locator("#redo").isDisabled(), true);

    // A valid JSON document with an out-of-canvas polygon must also be rejected.
    const invalidCoordinates = structuredClone(validProject);
    invalidCoordinates.bones.root.polygons = [[[10,10],[40,10],[1254,40]]];
    const invalidCoordinatesPath = join(importDir, "invalid-coordinates.json");
    writeFileSync(invalidCoordinatesPath, JSON.stringify(invalidCoordinates));
    await workbench.locator("#import").setInputFiles(invalidCoordinatesPath);
    await workbench.waitForFunction(() => document.querySelector("#status")?.textContent.includes("导入失败，原工作进度未更改：多边形坐标无效"));
    assert.match(await workbench.locator("#status").innerText(), /导入失败，原工作进度未更改：多边形坐标无效/);
    assert.equal(await workbench.locator("#undo").isDisabled(), true);
  } finally {
    rmSync(importDir, { recursive: true, force: true });
  }

  // Exercise the complete production export path with all 35 skeletal layers.
  const completeProject = { width: 1254, height: 1254, source: "approved-master", bones: {} };
  boneNames.forEach((name, index) => {
    completeProject.bones[name] = {
      polygons: [[[0, 0], [1253, 0], [1253, 1253], [0, 1253]]],
      brushStrokes: [],
      pivotX: 627, pivotY: 627, zIndex: index
    };
  });
  const completeDir = mkdtempSync(join(tmpdir(), "dragon-squish-complete-export-"));
  try {
  const completePath = join(completeDir, "complete.json");
  writeFileSync(completePath, JSON.stringify(completeProject));
  await workbench.locator("#import").setInputFiles(completePath);
  await workbench.waitForFunction(() => document.querySelector("#status")?.textContent.includes("35 个骨骼"));
  const completeDownloadPromise = workbench.waitForEvent("download");
  await workbench.locator("#exportAll").click();
  const completeDownload = await completeDownloadPromise;
  const completeZipPath = join(completeDir, "complete-portrait.zip");
  await completeDownload.saveAs(completeZipPath);
  const completeVerify = spawnSync("python3", ["-c", `
import json, sys, zipfile, struct
path = sys.argv[1]
expected = [
"root","pelvis","spine","chest","neck","head","ear-left","ear-right","horn-left","horn-right",
"hair-back","hair-side-left","hair-side-right","hair-bang-left","hair-bang-right",
"arm-left","forearm-left","hand-left","arm-right","forearm-right","hand-right",
"leg-left","shin-left","foot-left","leg-right","shin-right","foot-right",
"tail-base","tail-mid","tail-tip","wing-left","wing-right","skirt-left","skirt-right","companion"
]
with zipfile.ZipFile(path) as archive:
    assert archive.testzip() is None, "complete export ZIP CRC validation failed"
    names = set(archive.namelist())
    assert "portrait-layers.json" in names, "complete export must include the production manifest"
    manifest = json.loads(archive.read("portrait-layers.json"))
    assert len(manifest["layers"]) == 35, "manifest must contain exactly 35 layers"
    assert [layer["bone"] for layer in manifest["layers"]] == expected, "manifest bone order differs from the rig"
    assert len({layer["zIndex"] for layer in manifest["layers"]}) == 35, "manifest zIndex values must be unique"
    assert all((layer["width"], layer["height"]) == (1254, 1254) for layer in manifest["layers"]), "manifest canvas dimensions mismatch"
    for bone in expected:
        filename = "portrait-layers/" + bone + ".png"
        assert filename in names, "missing PNG: " + filename
        png = archive.read(filename)
        assert png[:8] == b"\\x89PNG\\r\\n\\x1a\\n", "invalid PNG signature: " + filename
        width, height = struct.unpack(">II", png[16:24])
        assert (width, height) == (1254, 1254), "incorrect PNG dimensions: " + filename
        assert png[25] in (4, 6) or b"tRNS" in png, "PNG has no transparency support: " + filename
print("Complete export verified: 35 PNGs, alpha-capable images, exact manifest, unique zIndex and ZIP CRC")
`, completeZipPath], { encoding: "utf8" });
  assert.equal(completeVerify.status, 0, completeVerify.stderr || completeVerify.stdout);
  assert.match(await workbench.locator("#status").innerText(), /包含正式 Manifest/);

  const auditDownloadPromise = workbench.waitForEvent("download");
  await workbench.locator("#exportAudit").click();
  const auditDownload = await auditDownloadPromise;
  const auditPath = join(completeDir, "portrait-layer-quality-report.json");
  await auditDownload.saveAs(auditPath);
  const qualityReport = JSON.parse(readFileSync(auditPath, "utf8"));
  assert.equal(qualityReport.reportType, "dragon-squish-portrait-layer-quality");
  assert.equal(qualityReport.schemaVersion, 3);
  assert.ok(qualityReport.layers.every(layer => Number.isInteger(layer.pixels.opaque) && Number.isInteger(layer.pixels.partialAlpha)));
  assert.ok(qualityReport.layers.every(layer => layer.pixels.opaque + layer.pixels.partialAlpha === layer.pixels.visible));
  assert.ok(Number.isInteger(qualityReport.summary.duplicateSilhouettes));
  assert.ok(qualityReport.summary.duplicateSilhouettes >= 0);
  assert.equal(qualityReport.summary.totalLayers, 35);
  assert.equal(qualityReport.summary.layersWithSelections, 35);
  assert.equal(qualityReport.summary.layersWithVisiblePixels, 35);
  assert.equal(qualityReport.layers.length, 35);
  assert.equal(qualityReport.layers[0].bone, "root");
  assert.ok(qualityReport.layers.every(layer => layer.pixels.visible > 0 && layer.pixels.bounds));
  await workbench.locator("#auditComposite").click();
  await workbench.waitForFunction(() => document.querySelector("#status")?.textContent.includes("最大单像素叠层数 35"));
  const overlapStatus = await workbench.locator("#status").innerText();
  assert.match(overlapStatus, /35层重叠像素/);
  assert.match(overlapStatus, /最大单像素叠层数 35/);
  assert.match(overlapStatus, /重叠可能是正常遮挡/);
  const overlapDownloadPromise = workbench.waitForEvent("download");
  await workbench.locator("#exportOverlapAudit").click();
  const overlapDownload = await overlapDownloadPromise;
  const overlapReportPath = join(completeDir, "portrait-composite-overlap-audit.json");
  await overlapDownload.saveAs(overlapReportPath);
  const overlapReport = JSON.parse(readFileSync(overlapReportPath, "utf8"));
  assert.equal(overlapReport.reportType, "dragon-squish-composite-overlap-audit");
  assert.equal(overlapReport.schemaVersion, 2);
  assert.equal(overlapReport.canvas.width, 1254);
  assert.equal(overlapReport.overlap.layerCount, 35);
  assert.equal(overlapReport.overlap.maxLayersPerPixel, 35);
  assert.ok(overlapReport.overlap.overlapPixels > 0);
  assert.ok(overlapReport.overlap.distribution["4+"] > 0);
  assert.ok(overlapReport.coverageGaps && Number.isInteger(overlapReport.coverageGaps.totalRegions), "overlap report must include connected coverage gap statistics");
  assert.equal(overlapReport.coverageGaps.connectivity, 8);
  assert.ok(overlapReport.limitations.some(item => item.includes("不自动判定为错误")),
    "limitations should explain overlap is not automatically treated as an error");
  // Build full-canvas masks, then erase local holes to produce deterministic coverage counts on visible artwork.
  const heatmapPatches = await workbench.evaluate(() => {
    const sourceCanvas = document.createElement("canvas"); sourceCanvas.width = W; sourceCanvas.height = H;
    const sourceContext = sourceCanvas.getContext("2d", {willReadFrequently:true});
    sourceContext.drawImage(source, 0, 0, W, H);
    const alpha = sourceContext.getImageData(0, 0, W, H).data;
    const patches = [];
    for (let y = 1; y < H - 12 && patches.length < 6; y += 5) {
      for (let x = 1; x < W - 12 && patches.length < 6; x += 5) {
        let solid = true;
        for (let py = y; py < y + 10 && solid; py++) for (let px = x; px < x + 10; px++) {
          if (alpha[(py * W + px) * 4 + 3] === 0) { solid = false; break; }
        }
        if (solid && patches.every(p => Math.abs(p.x - x) > 18 || Math.abs(p.y - y) > 18)) patches.push({x,y});
      }
    }
    if (patches.length !== 6) throw new Error("Could not find six separated visible 10x10 source patches");
    bones.forEach(([name]) => {
      // Give every bone a tiny valid mask so the composite can be built.
      state[name].polygons = [[[0,0],[2,0],[2,2],[0,2]]];
      state[name].brushStrokes = [];
    });
    // Construct 1/2/3/4-layer patches directly; leave patches 5 and 6 uncovered.
    for (let level = 1; level <= 4; level++) {
      const patch = patches[level - 1];
      const rect = [[patch.x,patch.y],[patch.x+10,patch.y],[patch.x+10,patch.y+10],[patch.x,patch.y+10]];
      for (let boneIndex = 0; boneIndex < level; boneIndex++) state[bones[boneIndex][0]].polygons.push(rect);
    }
    // A sixth patch is retained for the disconnected-component test below.
    return patches;
  });
  await workbench.locator("#toggleHeatmap").click();
  assert.equal(await workbench.locator("#toggleHeatmap").getAttribute("aria-pressed"), "true");
  assert.match(await workbench.locator("#status").innerText(), /红=原图可见但无层覆盖.*紫=4层及以上.*青色边缘/);
  const heatmapDiagnostics = await workbench.evaluate((patches) => {
    const pixels = heatmapCanvas.getContext("2d").getImageData(0, 0, 1254, 1254).data;
    const colors = { uncovered: 0, single: 0, double: 0, triple: 0, overlap4Plus: 0, boundary: 0 };
    // Canvas readback may round RGB channels by 1 due to alpha premultiplication.
    // Use a small tolerance instead of exact equality for semi-transparent heatmap colors.
    const near = (actual, expected) => Math.abs(actual - expected) <= 2;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] === 0) continue;
      if (near(pixels[i], 255) && near(pixels[i + 1], 55)) colors.uncovered++;
      else if (near(pixels[i], 60) && near(pixels[i + 1], 150)) colors.single++;
      else if (near(pixels[i], 40) && near(pixels[i + 1], 220)) colors.double++;
      else if (near(pixels[i], 255) && near(pixels[i + 1], 205)) colors.triple++;
      else if (near(pixels[i], 215) && near(pixels[i + 1], 80)) colors.overlap4Plus++;
      else if (near(pixels[i], 80) && near(pixels[i + 1], 235)) colors.boundary++;
    }
    const samples = patches.map((patch, index) => {
      const offset = ((patch.y + 5) * heatmapCanvas.width + patch.x + 5) * 4;
      return { index, x: patch.x + 5, y: patch.y + 5,
        rgba: Array.from(pixels.slice(offset, offset + 4)) };
    });
    return { width: heatmapCanvas.width, height: heatmapCanvas.height, colors, samples, gaps: latestCoverageGaps };
  }, heatmapPatches);
  assert.deepEqual([heatmapDiagnostics.width, heatmapDiagnostics.height], [1254, 1254]);
  assert.ok(heatmapDiagnostics.colors.uncovered > 0, "heatmap should render visible uncovered source pixels; diagnostics: " + JSON.stringify(heatmapDiagnostics));
  for (const category of ["single", "double", "triple", "overlap4Plus", "boundary"]) {
    assert.ok(heatmapDiagnostics.colors[category] > 0,
      "heatmap should render " + category + " pixels: " + JSON.stringify(heatmapDiagnostics.colors));
  }
  await workbench.locator("#focusLargestGap").click();
  assert.equal(await workbench.locator("#zoomRange").inputValue(), "200",
    "largest-gap navigation should zoom in for inspection");
  assert.match(await workbench.locator("#status").innerText(), /已定位最大疑似缺口/);
  const gapDiagnostics = await workbench.evaluate((patches) => {
    const sourceCanvas = document.createElement("canvas"); sourceCanvas.width = W; sourceCanvas.height = H;
    const sourceContext = sourceCanvas.getContext("2d", {willReadFrequently:true});
    sourceContext.drawImage(source, 0, 0, W, H);
    const alpha = sourceContext.getImageData(0, 0, W, H).data;
    const coverage = new Uint8Array(W * H);
    for (let p = 0; p < coverage.length; p++) if (alpha[p * 4 + 3] > 0) coverage[p] = 1;
    for (const patch of [patches[4], patches[5]]) {
      for (let y = patch.y; y < patch.y + 5; y++) for (let x = patch.x; x < patch.x + 5; x++) coverage[y * W + x] = 0;
    }
    const result = analyzeCoverageGaps(coverage, alpha);
    return result;
  }, heatmapPatches);
  assert.equal(gapDiagnostics.totalRegions, 2, "8-neighbor gap analysis should separate two disconnected test holes");
  assert.deepEqual(gapDiagnostics.regions.map(region => region.area), [25, 25]);
  assert.deepEqual(gapDiagnostics.regions.map(region => [region.bounds.width, region.bounds.height]), [[5,5],[5,5]]);
  await workbench.locator("#toggleHeatmap").click();
  assert.equal(await workbench.locator("#toggleHeatmap").getAttribute("aria-pressed"), "false");
  assert.match(await workbench.locator("#status").innerText(), /原图与选区未更改/);
  const heatmapDownloadDir = mkdtempSync(join(tmpdir(), "dragon-squish-heatmap-"));
  try {
    const heatmapDownloadPromise = workbench.waitForEvent("download");
    await workbench.locator("#exportHeatmap").click();
    const heatmapDownload = await heatmapDownloadPromise;
    const heatmapPath = join(heatmapDownloadDir, "portrait-overlap-heatmap.png");
    await heatmapDownload.saveAs(heatmapPath);
    const pngCheck = spawnSync("python3", ["-c", `
import struct, sys
data = open(sys.argv[1], "rb").read()
assert data[:8] == b"\\x89PNG\\r\\n\\x1a\\n", "heatmap export must be PNG"
assert struct.unpack(">II", data[16:24]) == (1254, 1254), "heatmap PNG must retain the full canvas size"
print("Heatmap PNG verified: signature and 1254x1254 dimensions")
`, heatmapPath], { encoding: "utf8" });
    assert.equal(pngCheck.status, 0, pngCheck.stderr || pngCheck.stdout);
    assert.match(await workbench.locator("#status").innerText(), /已导出 1254×1254 重叠热力图 PNG/);
  } finally {
    rmSync(heatmapDownloadDir, { recursive: true, force: true });
  }
  } finally {
    rmSync(completeDir, { recursive: true, force: true });
  }

  // The history stack is capped at 80 undoable edits, even after many pointer actions.
  for (let i = 0; i < 82; i++) {
    await layerCanvas.click({ position: { x: 100 + (i % 20) * 3, y: 100 + Math.floor(i / 20) * 3 } });
  }
  let undoCount = 0;
  while (!(await workbench.locator("#undo").isDisabled()) && undoCount < 100) {
    await workbench.locator("#undo").click();
    undoCount++;
  }
  assert.equal(undoCount, 80, "undo history must retain no more than 80 snapshots");
  assert.equal(await workbench.locator("#undo").isDisabled(), true);

  // Project save/load must preserve the active bone and unfinished polygon draft.
  const projectDir = mkdtempSync(join(tmpdir(), "dragon-squish-project-"));
  try {
    await workbench.evaluate(() => {
      current = "head";
      select.value = "head";
      draft = [[321, 456], [654, 789]];
      state.head.pivotX = 333;
      state.head.pivotY = 444;
      loadFields();
      redraw();
    });
    const projectDownloadPromise = workbench.waitForEvent("download");
    await workbench.locator("#project").click();
    const projectDownload = await projectDownloadPromise;
    const projectPath = join(projectDir, "portrait-layer-work.json");
    await projectDownload.saveAs(projectPath);
    const savedProject = JSON.parse(readFileSync(projectPath, "utf8"));
    assert.equal(savedProject.current, "head");
    assert.deepEqual(savedProject.draft, [[321, 456], [654, 789]]);
    assert.equal(savedProject.bones.head.pivotX, 333);
    assert.equal(savedProject.bones.head.pivotY, 444);

    await workbench.evaluate(() => {
      current = "root";
      select.value = "root";
      draft = [];
      state.head.pivotX = 100;
      state.head.pivotY = 100;
      loadFields();
      redraw();
    });
    await workbench.locator("#import").setInputFiles(projectPath);
    await workbench.waitForFunction(() => document.querySelector("#status")?.textContent.includes("草稿点：2"));
    const restoredProject = await workbench.evaluate(() => ({
      current, draft, pivotX: state.head.pivotX, pivotY: state.head.pivotY
    }));
    assert.equal(restoredProject.current, "head");
    assert.deepEqual(restoredProject.draft, [[321, 456], [654, 789]]);
    assert.deepEqual([restoredProject.pivotX, restoredProject.pivotY], [333, 444]);
  } finally {
    rmSync(projectDir, { recursive: true, force: true });
  }

  assert.deepEqual(workbenchErrors, [], "workbench reported uncaught browser errors");
  await workbench.close();

  console.log("PASS: mobile Chromium — 30s round start, +2 touch scoring, secondary-button filtering, concurrent multi-touch, 500/1000/1500 unlocks, reward dialog, collection persistence, no fake reward artwork, and workbench brush/eraser alpha-mask editing, undo/redo, solo view, ZIP CRC/content validation.");
  await context.close();
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
