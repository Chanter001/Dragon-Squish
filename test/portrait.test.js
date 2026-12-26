import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("approved portrait is wired into the game and offline app shell", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/style.css", import.meta.url), "utf8");
  const portraitPath = "./assets/银白龙姬与云灵伙伴(2).png";

  assert.match(html, new RegExp(portraitPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(html, /class="dragon-portrait"[^>]+alt=""/);
  assert.ok(sw.includes(portraitPath), "portrait must be precached for offline launch");
  assert.match(css, /\.character-rig\.character-portrait\{[^}]*width:min\(230px,68vw\)/);
  assert.match(css, /\.character-rig\.character-portrait\.bounce\{animation:character-bounce-portrait/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.character-rig\.character-portrait\{animation:none\}\}/);
});

test("portrait is presented as one master image, not falsely labelled as split bone art", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const character = html.match(/<span class="character-rig character-portrait"[^>]*>([\s\S]*?)<\/span>/);
  assert.ok(character, "portrait stage wrapper must exist");
  assert.equal((character[1].match(/<img\b/g) ?? []).length, 1);
  assert.doesNotMatch(character[1], /data-bone=/);
});
