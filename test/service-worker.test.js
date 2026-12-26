import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("service worker precaches only files that exist in the repository", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const shell = source.match(/const APP_SHELL=\[([\s\S]*?)\];/);
  assert.ok(shell, "APP_SHELL must be declared");
  const paths = [...shell[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
  for (const path of paths) {
    const relative = path === "./" ? "../index.html" : "../" + path.slice(2);
    await assert.doesNotReject(
      readFile(new URL(relative, import.meta.url)),
      `precache entry is missing: ${path}`
    );
  }
  assert.match(source, /dragon-squish-shell-v7/);
  assert.match(source, /event\.request\.mode\s*===\s*"navigate"/);
  assert.match(source, /throw error/);
  assert.doesNotMatch(source, /catch\(\)\s*=>\s*caches\.match\("\.\/index\.html"\)/);
});
