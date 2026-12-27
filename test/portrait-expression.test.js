import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("approved master portrait has face reactions authored in its source coordinate space", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(html, /class="portrait-expression" viewBox="0 0 1254 1254"/);
  assert.match(html, /class="expression-tap"/);
  assert.match(html, /class="expression-win"/);
  assert.match(html, /path d="M624 197 Q632 205 640 197"/);
  assert.match(html, /M623 196 Q632 209 641 196/);
  assert.match(css, /character-portrait\.face-tap \.portrait-expression \.expression-tap/);
  assert.match(css, /character-portrait\.face-win \.portrait-expression \.expression-win/);
  assert.ok(css.includes(".portrait-expression .expression-tap,"));
  assert.ok(css.includes(".portrait-expression .expression-win{opacity:0"));
  assert.ok(css.includes(".character-portrait.face-tap .portrait-expression .expression-tap{opacity:1}"));
  assert.ok(css.includes(".character-portrait.face-win .portrait-expression .expression-win{opacity:1}"));
  assert.match(css, /pointer-events:none/);
});

test("game events are wired to the portrait tap and unlock expressions", async () => {
  const game = await readFile(new URL("../src/game.js", import.meta.url), "utf8");
  const animation = await readFile(new URL("../src/animation.js", import.meta.url), "utf8");
  assert.match(game, /animation\.play\("tap"\)/);
  assert.match(game, /animation\.play\("win"\)/);
  assert.match(animation, /this\.root\.classList\.add\("bounce", "squish", "face-tap"\)/);
  assert.match(animation, /this\.root\.classList\.add\("win", "face-win"\)/);
  assert.match(animation, /remove\("bounce", "squish", "win", "face-tap", "face-win"\)/);
});

test("portrait expression markup stays attached to the approved master portrait", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const portraitStart = html.indexOf('id="character"');
  const portraitEnd = html.indexOf("</span>", portraitStart);
  const portraitMarkup = html.slice(portraitStart, portraitEnd);
  assert.ok(portraitStart >= 0 && portraitEnd > portraitStart);
  assert.match(portraitMarkup, /class="dragon-portrait"/);
  assert.match(portraitMarkup, /class="portrait-expression"/);
});
