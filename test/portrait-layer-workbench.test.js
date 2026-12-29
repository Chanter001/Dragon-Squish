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
  assert.match(implementation, /hasValidZOrder\(layers\)/);
  assert.match(implementation, /sort\(\(a,b\)=>a\.zIndex-b\.zIndex\)/);
  assert.match(implementation, /c\.drawImage\(layerCanvas\(layer\.bone\),0,0,W,H\)/);
});

test("composite review export is PNG and explicitly requests human visual review", () => {
  assert.match(html, /portrait-composite-review\.png/);
  assert.match(html, /请人工检查角色完整性、图层接缝与遮挡/);
  assert.match(html, /这不是自动视觉验收/);
});


test("composite review can be toggled off without changing layer selections", () => {
  assert.match(html, /if\(previewComposite\)\{previewComposite=false/);
  assert.match(html, /已返回原图工作视图/);
});

test("pixel coverage audit compares the rebuilt composite against the approved master", () => {
  assert.match(html, /function auditCompositePixels\(composite\)/);
  assert.match(html, /getImageData\(0,0,W,H\)/);
  assert.match(html, /if\(rebuilt\[i\+3\]===0\)missing\+\+/);
  assert.match(html, /coverage:sourceVisible\?\(\(sourceVisible-missing\)\/sourceVisible\*100\):100/);
  assert.match(html, /不能替代遮挡区域补画检查/);
});

test("composite overlap audit counts per-pixel layer coverage without treating overlap as failure", () => {
  assert.match(html, /function auditCompositeOverlap\(\)/);
  assert.match(html, /const pixelCount=W\*H,coverage=new Uint8Array\(pixelCount\)/);
  assert.match(html, /sourceOverlapPixels/);
  assert.match(html, /overlapOutsideSourcePixels/);
  assert.match(html, /maxLayersPerPixel/);
  assert.match(html, /overlapRatioOfCoveredPixels/);
  assert.match(html, /distribution/);
  assert.match(html, /重叠可能是正常遮挡/);
});

test("composite overlap audit can be exported as a structured JSON report", () => {
  assert.match(html, /id="exportOverlapAudit">导出拼合与重叠报告/);
  assert.match(html, /function buildCompositeQualityReport\(\)/);
  assert.match(html, /reportType:"dragon-squish-composite-overlap-audit"/);
  assert.match(html, /schemaVersion:2/);
  assert.match(html, /buildOverlapHeatmap\(\);\s*return \{/);
  assert.match(html, /coverageGaps:latestCoverageGaps/);
  assert.match(html, /coverage:auditCompositePixels\(compositeCanvas\)/);
  assert.match(html, /overlap:auditCompositeOverlap\(\)/);
  assert.match(html, /portrait-composite-overlap-audit\.json/);
  assert.match(html, /不自动判定为错误/);
});

test("pixel coverage audit is available as a dedicated workbench action", () => {
  assert.match(html, /id="auditComposite">检查拼合与重叠/);
  assert.match(html, /\$\("auditComposite"\)\.onclick/);
});


test("workbench exposes a current-layer pixel bounds audit", () => {
  assert.match(html, /id="auditLayer">检查当前图层像素/);
  assert.match(html, /function auditLayerPixels\(name\)/);
  assert.match(html, /getImageData\(0,0,W,H\)/);
  assert.match(html, /boundsAreaRatio/);
  assert.match(html, /边缘接触仅提示检查，不代表一定裁切/);
  assert.match(html, /\$\("auditLayer"\)\.onclick/);
});


test("workbench exports a structured quality report for all 35 layers", () => {
  assert.match(html, /id="exportAudit">导出35层质量报告/);
  assert.match(html, /function buildLayerQualityReport\(\)/);
  assert.match(html, /reportType:"dragon-squish-portrait-layer-quality"/);
  assert.match(html, /schemaVersion:3/);
  assert.match(html, /opaque:pixels\.opaque/);
  assert.match(html, /partialAlpha:pixels\.partial/);
  assert.match(html, /totalLayers:layers\.length/);
  assert.match(html, /duplicateSilhouettes:duplicateSilhouetteCount/);
  assert.match(html, /layersMissingSelections:/);
  assert.match(html, /visibleRatio:pixels\.ratio/);
  assert.match(html, /touchesCanvasEdge:pixels\.touches/);
  assert.match(html, /duplicate-z-index/);
  assert.match(html, /pivot-out-of-canvas/);
  assert.match(html, /portrait-layer-quality-report\.json/);
  assert.match(html, /报告不代表美术完整性验收/);
});


test("35-layer quality report detects identical alpha silhouettes and verifies hash matches pixel-by-pixel", () => {
  assert.match(html, /const alphaMask=new Uint8Array\(W\*H\)/);
  assert.match(html, /hashA=Math\.imul\(hashA\^alpha,16777619\)/);
  assert.match(html, /candidate\.mask\.every\(\(alpha,index\)=>alpha===layer\.silhouette\.mask\[index\]\)/);
  assert.match(html, /duplicate-alpha-silhouette:/);
  assert.match(html, /duplicateSilhouettes:duplicateSilhouetteCount/);
});

test("overlap heatmap visualizes uncovered, single, multi-layer and coverage-boundary hints", () => {
  assert.match(html, /id="toggleHeatmap" aria-pressed="false">重叠热力图/);
  assert.match(html, /function buildOverlapHeatmap\(\)/);
  assert.match(html, /data\[i\]=255;data\[i\+1\]=55;data\[i\+2\]=70/);
  assert.match(html, /data\[i\]=60;data\[i\+1\]=150;data\[i\+2\]=255/);
  assert.match(html, /data\[i\]=215;data\[i\+1\]=80;data\[i\+2\]=255/);
  assert.match(html, /相邻覆盖层数变化/);
  assert.match(html, /不代表美术判定/);
  assert.match(html, /\$\("toggleHeatmap"\)\.onclick/);
});


test("uncovered source pixels are grouped into 8-neighbor connected coverage gaps", () => {
  assert.match(html, /function analyzeCoverageGaps\(coverage,sourceAlpha\)/);
  assert.match(html, /const visited=new Uint8Array\(W\*H\),queue=new Int32Array\(W\*H\)/);
  assert.match(html, /connectivity:8/);
  assert.match(html, /totalRegions:regions\.length/);
  assert.match(html, /centroid:/);
  assert.match(html, /micro:tail<8/);
  assert.match(html, /疑似未覆盖区域 /);
  assert.match(html, /中心\(/);
  assert.match(html, /前3块：/);
});

test("overlap heatmap can be exported as a full-size PNG without changing project state", () => {
  assert.match(html, /id="exportHeatmap">导出热力图 PNG/);
  assert.match(html, /\$\("exportHeatmap"\)\.onclick/);
  assert.match(html, /portrait-overlap-heatmap\.png/);
  assert.match(html, /1254×1254 重叠热力图 PNG/);
  assert.match(html, /颜色不是美术错误判定/);
});


test("workbench provides undo, redo and draft-cancel keyboard shortcuts without intercepting form fields", () => {
  const start = html.indexOf('document.addEventListener("keydown"');
  const end = html.indexOf("source.onload=", start);
  const implementation = html.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(implementation, /target\?\.closest\?\.\("input,select,textarea,\[contenteditable='true'\]"\)/);
  assert.match(implementation, /event\.ctrlKey\|\|event\.metaKey/);
  assert.match(implementation, /event\.key\.toLowerCase\(\)==="z"\|\|event\.key\.toLowerCase\(\)==="y"/);
  assert.match(implementation, /event\.key\.toLowerCase\(\)==="y"\|\|\(event\.key\.toLowerCase\(\)==="z"&&event\.shiftKey\)/);
  assert.match(implementation, /else undo\(\)/);
  assert.match(implementation, /event\.key==="Escape"&&draft\.length/);
  assert.match(implementation, /已取消当前未闭合选区/);
});


test("work progress export preserves the active bone and unfinished polygon draft", () => {
  assert.match(html, /current,draft:draft\.map\(p=>\[p\[0\],p\[1\]\]\),bones:state/);
  assert.match(html, /包含35层状态、当前骨骼与未闭合选区草稿/);
});

test("work progress import restores current bone and draft while retaining legacy compatibility", () => {
  const start = html.indexOf('$("import").onchange');
  const end = html.indexOf('document.addEventListener("keydown"', start);
  const implementation = html.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(implementation, /const nextCurrent=data\.current\?\?"root"/);
  assert.match(implementation, /const nextDraft=data\.draft\?\?\[\]/);
  assert.match(implementation, /当前骨骼无效/);
  assert.match(implementation, /未闭合选区草稿无效/);
  assert.match(implementation, /current=nextCurrent;select\.value=current;draft=nextDraft\.map/);
  assert.match(implementation, /for\(const \[name\] of bones\)state\[name\]=staged\[name\]/);
});


test("brush strokes are owned by one pointer and ignore unrelated multi-touch events", () => {
  const start = html.indexOf('canvas.addEventListener("pointerdown"');
  const end = html.indexOf('function setTool(next)', start);
  const implementation = html.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(implementation, /if\(activeStroke\)return/);
  assert.match(implementation, /pointerId:e\.pointerId/);
  assert.match(implementation, /e\.pointerId!==activeStroke\.pointerId/);
  assert.match(implementation, /function finishStroke\(e\)/);
  assert.match(implementation, /canvas\.addEventListener\("lostpointercapture",finishStroke\)/);
});


test("workbench exports only a draft manifest candidate, never the runtime manifest filename", () => {
  assert.match(html, /导出候选清单 JSON/);
  assert.match(html, /portrait-layers\.draft\.json/);
  assert.doesNotMatch(html, /name:"portrait-layers\.json"/);
  assert.doesNotMatch(html, /\},"portrait-layers\.json"\)/);
  assert.match(html, /尚未通过美术验收，不可接入运行时/);
  assert.match(html, /完成隐藏区域补绘和人工视觉验收后/);
});


test("root is a non-drawing anchor and never requires a visible selection", () => {
  assert.match(html, /if\(name===\"root\"\)return out/);
  assert.match(html, /name!==\"root\"&&!state\[name\]\.polygons\.length/);
  assert.match(html, /const names=\[\"root\",\.\.\.bones/);
  assert.match(html, /bone!==\"root\"&&!hasSelection/);
  assert.match(html, /bone===\"root\"&&pixels\.visible>0/);
  assert.match(html, /current!==\"root\"&&!s\.polygons\.length/);
  assert.match(html, /全透明 root\.png（非绘制锚点）/);
});


test("workbench constrains every layer zIndex to the runtime-safe 0–34 range", () => {
  assert.match(html, /id="zIndex" type="number" min="0" max="34" step="1"/);
  assert.match(html, /function hasValidZOrder\(layers\)/);
  assert.match(html, /layer\.zIndex>=0&&layer\.zIndex<bones\.length/);
  assert.match(html, /35 层 Z 顺序必须是 0–34 的唯一整数/);
  assert.match(html, /validZOrder=hasValidZOrder\(layers\)/);
  assert.match(html, /if\(!hasValidZOrder\(layers\)\)/);
  assert.match(html, /z-index-out-of-range/);
});


test("workbench import rejects out-of-range zIndex values as well as duplicates", () => {
  const start = html.indexOf('$("import").onchange');
  const end = html.indexOf('document.addEventListener("keydown"', start);
  const implementation = html.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(implementation, /part\.zIndex<0\|\|part\.zIndex>=bones\.length/);
  assert.match(implementation, /zOrders\.has\(part\.zIndex\)/);
});
