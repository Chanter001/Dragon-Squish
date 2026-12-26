import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("approved master portrait has face reactions authored in its source coordinate space", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(html, /class="portrait-expression" viewBox="0 0 1254 1254"/);
  assert.match(html, /class="expression-tap"/);
  assert.match(html, /class="expression-win"/);
  assert.match(html, /path d="M600 220 Q620 234 642 219"/);
  assert.match(html, /M600 219 Q620 239 642 217/);
  assert.match(css, /character-portrait\.face-tap \.portrait-expression \.expression-tap/);
  assert.match(css, /character-portrait\.face-win \.portrait-expression \.expression-win/);
  assert.match(css, /pointer-events:none/);
});
