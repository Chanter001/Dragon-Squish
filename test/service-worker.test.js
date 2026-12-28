import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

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
  assert.match(source, /dragon-squish-shell-v12/);
  assert.match(source, /event\.request\.mode\s*===\s*"navigate"/);
  assert.match(source, /throw error/);
  assert.doesNotMatch(source, /catch\(\)\s*=>\s*caches\.match\("\.\/index\.html"\)/);
});


test("offline fallback is limited to document navigations", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const context = {
    URL,
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; }
    },
    caches: {
      match: async request => request === "./index.html" ? "offline app shell" : null
    },
    fetch: async () => { throw new Error("offline"); }
  };
  vm.runInNewContext(source, context);

  const request = mode => {
    let response;
    handlers.fetch({
      request: { method: "GET", mode, destination: mode === "navigate" ? "document" : "image", url: "https://dragon.test/art.webp" },
      respondWith: promise => { response = promise; }
    });
    return response;
  };

  assert.equal(await request("navigate"), "offline app shell");
  await assert.rejects(request("no-cors"), /offline/);
});


test("activation deletes only obsolete Dragon Squish caches and preserves other apps", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const deleted = [];
  let claimed = false;
  const existing = [
    "dragon-squish-shell-v10",
    "dragon-squish-shell-v11",
    "dragon-squish-shell-v12",
    "another-app-shell-v4",
    "shared-offline-documents"
  ];
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      clients: { claim: async () => { claimed = true; } }
    },
    caches: {
      keys: async () => existing,
      delete: async key => { deleted.push(key); return true; }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let activation;
  handlers.activate({ waitUntil: promise => { activation = promise; } });
  await activation;

  assert.deepEqual(deleted.sort(), [
    "dragon-squish-shell-v10",
    "dragon-squish-shell-v11"
  ]);
  assert.equal(claimed, true, "the activated worker should claim its clients");
});
