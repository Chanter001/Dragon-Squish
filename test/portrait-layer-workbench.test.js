import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../tools/portrait-layer-workbench.html", import.meta.url), "utf8");

test("portrait workbench exposes composite preview and review export", () => {
  assert.match(html, /id="previewComposite"[^>]*>预览35层拼合/);
  assert.match(html, /id="exportComposite">导出拼合检查图/);
  assert.match(html, /function buildComposite\(\)/);
});

test("composite preview requires all 35 selections and unique z-order", () => {
  const start = html.indexOf("function buildComposite()");
  const end = html.indexOf('$("previewComposite").onclick', start);
  const implementation = html.slice(start, end);
  assert.match(implementation, /const missing=bones\.filter/);
  assert.match(implementation, /if\(missing\.length\)throw Error/);
  assert.match(implementation, /new Set\(layers\.map\(layer=>layer\.zIndex\)\)/);
  assert.match(implementation, /sort\(\(a,b\)=>a\.zIndex-b\.zIndex\)/);
  assert.match(implementation, /c\.drawImage\(layerCanvas\(layer\.bone\),0,0,W,H\)/);
});

test("composite review export is PNG and explicitly requests human visual review", () => {
  assert.match(html, /portrait-composite-review\.png/);
  assert.match(html, /请人工检查角色完整性、图层接缝与遮挡/);
  assert.match(html, /这不是自动视觉验收/);
});
