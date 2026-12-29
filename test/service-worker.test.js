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
  assert.match(source, /dragon-squish-shell-v17/);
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
    caches: { keys: async () => [],
      open: async () => ({
        match: async request => request === "./index.html" ? "offline app shell" : null
      })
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
    "dragon-squish-shell-v13",
    "another-app-shell-v4",
    "shared-offline-documents"
  ];
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      clients: { claim: async () => { claimed = true; } }
    },
    caches: { keys: async () => [],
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
    "dragon-squish-shell-v11",
    "dragon-squish-shell-v12",
    "dragon-squish-shell-v13"
  ]);
  assert.equal(claimed, true, "the activated worker should claim its clients");
});


test("fetch reads and writes only the Dragon Squish cache", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const ownCache = new Map();
  const foreignCache = new Map([["https://dragon.test/art.webp", "another app's stale image"]]);
  const networkResponse = { ok: true, clone: () => "fresh cached image" };
  const context = {
    URL,
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; }
    },
    caches: { keys: async () => [],
      open: async name => {
        assert.equal(name, "dragon-squish-shell-v17");
        return {
          match: async request => ownCache.get(typeof request === "string" ? request : request.url) ?? null,
          put: async (request, response) => { ownCache.set(request.url, response); }
        };
      }
    },
    fetch: async () => networkResponse,
    Promise
  };
  vm.runInNewContext(source, context);

  let responsePromise;
  const request = { method: "GET", mode: "cors", destination: "image", url: "https://dragon.test/art.webp" };
  handlers.fetch({ request, respondWith: promise => { responsePromise = promise; } });

  assert.equal(await responsePromise, networkResponse, "a foreign cache entry must not shadow the network response");
  assert.equal(ownCache.get(request.url), "fresh cached image", "successful assets should be persisted in the app cache");
  assert.equal(foreignCache.get(request.url), "another app's stale image", "other app caches must remain untouched");
});


test("fetch serves an app-cache hit without contacting the network", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  let networkCalls = 0;
  const cachedResponse = { source: "app cache" };
  const context = {
    URL,
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; }
    },
    caches: { keys: async () => [],
      open: async name => {
        assert.equal(name, "dragon-squish-shell-v17");
        return {
          match: async request => request.url === "https://dragon.test/cached.webp" ? cachedResponse : null,
          put: async () => { throw new Error("put should not run on a cache hit"); }
        };
      }
    },
    fetch: async () => { networkCalls++; throw new Error("network must not be used"); },
    Promise
  };
  vm.runInNewContext(source, context);

  let responsePromise;
  handlers.fetch({
    request: { method: "GET", mode: "cors", destination: "image", url: "https://dragon.test/cached.webp" },
    respondWith: promise => { responsePromise = promise; }
  });

  assert.equal(await responsePromise, cachedResponse);
  assert.equal(networkCalls, 0);
});


test("fetch keeps successful network responses when cache writes fail", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const networkResponse = { ok: true, clone: () => ({ copy: true }) };
  let putCalls = 0;
  const context = {
    URL,
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; }
    },
    caches: { keys: async () => [],
      open: async () => ({
        match: async () => null,
        put: async () => { putCalls++; throw new Error("quota exceeded"); }
      })
    },
    fetch: async () => networkResponse,
    Promise
  };
  vm.runInNewContext(source, context);

  let responsePromise;
  handlers.fetch({
    request: { method: "GET", mode: "cors", destination: "image", url: "https://dragon.test/new.webp" },
    respondWith: promise => { responsePromise = promise; }
  });

  assert.equal(await responsePromise, networkResponse);
  assert.equal(putCalls, 1);
});


test("fetch handler leaves non-GET and cross-origin requests to the browser", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  let cacheOpens = 0;
  let networkCalls = 0;
  const context = {
    URL,
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; }
    },
    caches: { keys: async () => [], open: async () => { cacheOpens++; return {}; } },
    fetch: async () => { networkCalls++; return {}; },
    Promise
  };
  vm.runInNewContext(source, context);

  for (const request of [
    { method: "POST", mode: "cors", destination: "", url: "https://dragon.test/submit" },
    { method: "GET", mode: "cors", destination: "image", url: "https://cdn.example/image.webp" }
  ]) {
    let intercepted = false;
    handlers.fetch({ request, respondWith: () => { intercepted = true; } });
    assert.equal(intercepted, false, "the browser should handle this request directly");
  }

  assert.equal(cacheOpens, 0);
  assert.equal(networkCalls, 0);
});


test("fetch does not cache unsuccessful responses or document navigations", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const putCalls = [];
  const networkResponses = [
    { ok: false, status: 503, clone: () => ({ cached: "error" }) },
    { ok: true, status: 200, clone: () => ({ cached: "document" }) }
  ];
  let networkIndex = 0;
  const context = {
    URL,
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; }
    },
    caches: { keys: async () => [],
      open: async () => ({
        match: async () => null,
        put: async (request, response) => { putCalls.push({ url: request.url, response }); }
      })
    },
    fetch: async () => networkResponses[networkIndex++],
    Promise
  };
  vm.runInNewContext(source, context);

  const dispatch = async request => {
    let responsePromise;
    handlers.fetch({ request, respondWith: promise => { responsePromise = promise; } });
    return responsePromise;
  };

  const failedAsset = await dispatch({
    method: "GET", mode: "cors", destination: "image",
    url: "https://dragon.test/broken.webp"
  });
  assert.equal(failedAsset.status, 503);

  const documentResponse = await dispatch({
    method: "GET", mode: "navigate", destination: "document",
    url: "https://dragon.test/next-page"
  });
  assert.equal(documentResponse.status, 200);
  assert.deepEqual(putCalls, [], "failed responses and documents must not enter the runtime asset cache");
});



test("install does not skip waiting when app-shell precaching fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const events = [];
  const failure = new Error("app-shell asset unavailable");
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { events.push("skipWaiting"); }
    },
    caches: { keys: async () => [],
      open: async name => {
        assert.equal(name, "dragon-squish-shell-v17");
        return {
          addAll: async paths => {
            events.push("addAll");
            assert.ok(paths.includes("./index.html"));
            throw failure;
          }
        };
      },
      delete: async name => { events.push("delete:" + name); return true; }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await assert.rejects(installation, /app-shell asset unavailable/);
  assert.deepEqual(events, ["addAll", "delete:dragon-squish-shell-v17"], "failed staging cache must be cleaned without skipping waiting");
});


test("install skips waiting only after the complete app shell is precached", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const events = [];
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { events.push("skipWaiting"); }
    },
    caches: { keys: async () => [],
      open: async () => ({
        addAll: async paths => {
          events.push("addAll");
          assert.ok(paths.length > 0);
        }
      })
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await installation;
  assert.deepEqual(events, ["addAll", "skipWaiting"]);
});



test("activation claims clients even when an obsolete app cache cannot be deleted", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const attempted = [];
  let claimed = false;
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      clients: { claim: async () => { claimed = true; } }
    },
    caches: { keys: async () => [],
      keys: async () => [
        "dragon-squish-shell-v11",
        "dragon-squish-shell-v12",
        "another-app-shell-v4"
      ],
      delete: async key => {
        attempted.push(key);
        if (key === "dragon-squish-shell-v11") throw new Error("storage temporarily unavailable");
        return true;
      }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let activation;
  handlers.activate({ waitUntil: promise => { activation = promise; } });
  await activation;

  assert.deepEqual(attempted.sort(), ["dragon-squish-shell-v11", "dragon-squish-shell-v12"]);
  assert.equal(claimed, true, "a failed stale-cache cleanup must not block activation");
});


test("activation claims clients when cache enumeration is unavailable", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  let claimed = false;
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      clients: { claim: async () => { claimed = true; } }
    },
    caches: { keys: async () => [],
      keys: async () => { throw new Error("cache storage unavailable"); }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let activation;
  handlers.activate({ waitUntil: promise => { activation = promise; } });
  await activation;
  assert.equal(claimed, true);
});



test("install removes a partial app cache when precaching fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const events = [];
  const failure = new Error("app-shell asset unavailable");
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { events.push("skipWaiting"); }
    },
    caches: { keys: async () => [],
      open: async name => {
        assert.equal(name, "dragon-squish-shell-v17");
        return {
          addAll: async paths => {
            events.push("addAll");
            assert.ok(paths.length > 0);
            events.push("partial-write");
            throw failure;
          }
        };
      },
      delete: async name => {
        events.push("delete:" + name);
        return true;
      }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await assert.rejects(installation, /app-shell asset unavailable/);
  assert.deepEqual(events, [
    "addAll",
    "partial-write",
    "delete:dragon-squish-shell-v17"
  ], "failed precaching must remove its partial cache and must not skip waiting");
});


test("install still rejects when partial-cache cleanup also fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  let deleteCalls = 0;
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { throw new Error("skipWaiting must not run"); }
    },
    caches: { keys: async () => [],
      open: async () => ({
        addAll: async () => { throw new Error("precache failed"); }
      }),
      delete: async name => {
        assert.equal(name, "dragon-squish-shell-v17");
        deleteCalls++;
        throw new Error("storage cleanup unavailable");
      }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await assert.rejects(installation, /precache failed/);
  assert.equal(deleteCalls, 1, "cleanup should be attempted exactly once");
});



test("install removes only its new cache after app-shell precaching fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const events = [];
  const failure = new Error("new shell asset unavailable");
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { events.push("skipWaiting"); }
    },
    caches: { keys: async () => [],
      open: async name => {
        assert.equal(name, "dragon-squish-shell-v17");
        events.push("open:v14");
        return { addAll: async () => { events.push("addAll"); throw failure; } };
      },
      delete: async name => { events.push("delete:" + name); return true; }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await assert.rejects(installation, /new shell asset unavailable/);
  assert.deepEqual(events, ["open:v14", "addAll", "delete:dragon-squish-shell-v17"]);
  assert.ok(!events.includes("skipWaiting"));
});


test("install preserves the precache error if staging-cache rollback also fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const precacheFailure = new Error("primary precache failure");
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { throw new Error("must not skip waiting"); }
    },
    caches: { keys: async () => [],
      open: async () => ({ addAll: async () => { throw precacheFailure; } }),
      delete: async name => {
        assert.equal(name, "dragon-squish-shell-v17");
        throw new Error("rollback storage failure");
      }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await assert.rejects(installation, /primary precache failure/);
});


test("install rolls back its staging cache when CacheStorage.open fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const events = [];
  const openFailure = new Error("cache storage open failed");
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { events.push("skipWaiting"); }
    },
    caches: { keys: async () => [],
      open: async name => {
        events.push("open:" + name);
        throw openFailure;
      },
      delete: async name => {
        events.push("delete:" + name);
        return true;
      }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await assert.rejects(installation, /cache storage open failed/);
  assert.deepEqual(events, [
    "open:dragon-squish-shell-v17",
    "delete:dragon-squish-shell-v17"
  ], "an unavailable staging cache must not proceed to skip waiting");
});


test("install preserves a pre-existing same-named cache when precaching fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const events = [];
  const failure = new Error("refresh precache failed");
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { events.push("skipWaiting"); }
    },
    caches: {
      keys: async () => ["dragon-squish-shell-v17", "unrelated-cache"],
      open: async name => {
        events.push("open:" + name);
        return { addAll: async () => { events.push("addAll"); throw failure; } };
      },
      delete: async name => { events.push("delete:" + name); return true; }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await assert.rejects(installation, /refresh precache failed/);
  assert.deepEqual(events, [
    "open:dragon-squish-shell-v17",
    "addAll"
  ], "an existing cache may belong to the active worker and must not be deleted");
});


test("install does not delete a cache when cache enumeration fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const events = [];
  const failure = new Error("precache failed after key enumeration failure");
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { events.push("skipWaiting"); }
    },
    caches: {
      keys: async () => { events.push("keys"); throw new Error("cache enumeration unavailable"); },
      open: async name => {
        events.push("open:" + name);
        return { addAll: async () => { events.push("addAll"); throw failure; } };
      },
      delete: async name => { events.push("delete:" + name); return true; }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await assert.rejects(installation, /precache failed after key enumeration failure/);
  assert.deepEqual(events, ["keys", "open:dragon-squish-shell-v17", "addAll"],
    "when existing-cache state is unknown, rollback must fail closed and avoid deletion");
});

test("install can activate after successful precaching when cache enumeration is unavailable", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const events = [];
  const context = {
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting: async () => { events.push("skipWaiting"); }
    },
    caches: {
      keys: async () => { events.push("keys"); throw new Error("cache enumeration unavailable"); },
      open: async name => {
        events.push("open:" + name);
        return { addAll: async paths => { events.push("addAll"); assert.ok(paths.length > 0); } };
      },
      delete: async name => { events.push("delete:" + name); return true; }
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let installation;
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await installation;
  assert.deepEqual(events, ["keys", "open:dragon-squish-shell-v17", "addAll", "skipWaiting"]);
});


test("fetch serves the network when opening the app cache fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const networkResponse = { ok: true, status: 200, clone: () => ({ cached: true }) };
  let networkCalls = 0;
  const context = {
    URL,
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; }
    },
    caches: {
      open: async () => { throw new Error("CacheStorage unavailable"); }
    },
    fetch: async request => {
      networkCalls++;
      assert.equal(request.url, "https://dragon.test/online.webp");
      return networkResponse;
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let responsePromise;
  handlers.fetch({
    request: { method: "GET", mode: "cors", destination: "image", url: "https://dragon.test/online.webp" },
    respondWith: promise => { responsePromise = promise; }
  });

  assert.equal(await responsePromise, networkResponse);
  assert.equal(networkCalls, 1, "the request should fall back to the network exactly once");
});


test("fetch serves the network when reading the app cache fails", async () => {
  const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const handlers = {};
  const cacheFailure = new Error("CacheStorage match unavailable");
  const networkResponse = { ok: true, status: 200, clone: () => ({ cached: true }) };
  let networkCalls = 0;
  const context = {
    URL,
    self: {
      location: { origin: "https://dragon.test" },
      addEventListener: (type, handler) => { handlers[type] = handler; }
    },
    caches: {
      open: async name => {
        assert.equal(name, "dragon-squish-shell-v17");
        return { match: async () => { throw cacheFailure; } };
      }
    },
    fetch: async request => {
      networkCalls++;
      assert.equal(request.url, "https://dragon.test/online-after-match-failure.webp");
      return networkResponse;
    },
    Promise
  };
  vm.runInNewContext(source, context);

  let responsePromise;
  handlers.fetch({
    request: {
      method: "GET", mode: "cors", destination: "image",
      url: "https://dragon.test/online-after-match-failure.webp"
    },
    respondWith: promise => { responsePromise = promise; }
  });

  assert.equal(await responsePromise, networkResponse);
  assert.equal(networkCalls, 1, "a failed cache read must fall back to exactly one network request");
});
