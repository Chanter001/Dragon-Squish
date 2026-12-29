import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("service worker precaches every direct game module for reliable offline startup", async () => {
  const [game, worker] = await Promise.all([
    readFile(new URL("../src/game.js", import.meta.url), "utf8"),
    readFile(new URL("../sw.js", import.meta.url), "utf8")
  ]);
  const imports = [...game.matchAll(/^import\s+.*?from\s+["'](\.\/[^"']+)["'];?\s*$/gm)]
    .map(([, path]) => "./src/" + path.slice(2));
  const shellMatch = worker.match(/const APP_SHELL=\[([\s\S]*?)\];/);
  assert.ok(shellMatch, "service worker must declare APP_SHELL");
  for (const path of imports) {
    assert.ok(shellMatch[1].includes(JSON.stringify(path)), `APP_SHELL must include ${path}`);
  }
  assert.match(worker, /dragon-squish-shell-v17/, "portrait fallback update must invalidate the previous app shell cache");
  assert.ok(shellMatch[1].includes('"./src/portrait-layer-loader.js?v=20261230-rig-fallback"'), "APP_SHELL must precache the versioned safe portrait loader");
});
