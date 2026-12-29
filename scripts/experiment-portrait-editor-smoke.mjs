import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createRequire } from "node:module";

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||"/tmp/dragon-playwright/node_modules/playwright");
const server=spawn("python3",["-m","http.server","4173","--bind","127.0.0.1"],{cwd:process.cwd(),stdio:"ignore"});
let browser;
try{
  let ready=false;
  for(let i=0;i<40;i++){try{const r=await fetch("http://127.0.0.1:4173/portrait-editor.html");if(r.ok){ready=true;break;}}catch{}await delay(250);}
  assert.equal(ready,true,"portrait editor server did not start");
  browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
  const page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:4173/portrait-editor.html",{waitUntil:"networkidle"});
  assert.match(await page.title(),/35 层编辑器/);
  const pngs=await page.evaluate(()=>{
    const make=color=>{const c=document.createElement("canvas");c.width=1254;c.height=1254;const x=c.getContext("2d");x.fillStyle=color;x.fillRect(0,0,1254,1254);return c.toDataURL("image/png").split(",")[1];};
    const mixed=document.createElement("canvas");mixed.width=1254;mixed.height=1254;const mixedCtx=mixed.getContext("2d");
    const pixels=mixedCtx.createImageData(2,1);pixels.data.set([255,0,0,128,0,255,0,255]);mixedCtx.putImageData(pixels,1000,0);
    const empty=document.createElement("canvas");empty.width=1254;empty.height=1254;
    return {red:make("#ff0000"),blue:make("#0000ff"),mixed:mixed.toDataURL("image/png").split(",")[1],empty:empty.toDataURL("image/png").split(",")[1],small:(()=>{const c=document.createElement("canvas");c.width=16;c.height=16;return c.toDataURL("image/png").split(",")[1];})()};
  });
  const red=Buffer.from(pngs.red,"base64"),blue=Buffer.from(pngs.blue,"base64"),mixed=Buffer.from(pngs.mixed,"base64"),empty=Buffer.from(pngs.empty,"base64"),small=Buffer.from(pngs.small,"base64");
  const initialFixtures=[
    {name:"root.png",mimeType:"image/png",buffer:red},
    {name:"pelvis.png",mimeType:"image/png",buffer:blue},
    {name:"chest.png",mimeType:"image/png",buffer:mixed},
    {name:"head.png",mimeType:"image/png",buffer:empty}
  ];
  await page.locator("#layer-files").setInputFiles(initialFixtures);
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="4 / 35 层");
  // Stage 36: an older, slower decode for the same bone must not overwrite a newer import.
  await page.evaluate(()=>{
    window.__stage36OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage36FirstImportStarted=false;
    window.__stage36FirstDecodeFinished=false;
    window.__stage36GatedSource=null;
    window.__stage36ReleaseFirstImport=null;
    window.__stage36FirstImportGate=new Promise(resolve=>{window.__stage36ReleaseFirstImport=resolve;});
    window.createImageBitmap=async function(source,...args){
      if(source?.name==="ear-right.png"&&!window.__stage36FirstImportStarted){
        window.__stage36FirstImportStarted=true;
        window.__stage36GatedSource=source;
        await window.__stage36FirstImportGate;
      }
      const bitmap=await window.__stage36OriginalCreateImageBitmap.call(this,source,...args);
      if(source===window.__stage36GatedSource)window.__stage36FirstDecodeFinished=true;
      return bitmap;
    };
  });
  await page.locator("#layer-files").setInputFiles({name:"ear-right.png",mimeType:"image/png",buffer:red});
  await page.waitForFunction(()=>window.__stage36FirstImportStarted===true,{timeout:10000});
  await page.locator("#layer-files").setInputFiles({name:"ear-right.png",mimeType:"image/png",buffer:blue});
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="5 / 35 层",{timeout:10000});
  await page.evaluate(()=>window.__stage36ReleaseFirstImport());
  // Wait for the older gated decode itself to finish. Its stale result must
  // be discarded; waiting for a success notice here is invalid because the
  // newer import's notice was already emitted before the gate was released.
  await page.waitForFunction(()=>window.__stage36FirstDecodeFinished===true,{timeout:10000});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
  const latestImportPixel=await page.locator("#preview").evaluate(c=>Array.from(c.getContext("2d").getImageData(0,0,1,1).data));
  assert.deepEqual(latestImportPixel,[0,0,255,255],"the latest same-bone import must win even when the earlier PNG decode finishes last");
  // The composite pixel alone cannot prove ear-right committed (pelvis below is
  // also blue); export the selected layer and compare its exact bytes.
  assert.equal(await page.locator("#selected-name").innerText(),"ear-right");
  const stage36ExportPromise=page.waitForEvent("download",{timeout:15000});
  await page.locator("#export-selected-layer").click();
  const stage36Export=await stage36ExportPromise;
  assert.equal(stage36Export.suggestedFilename(),"ear-right.png");
  const {readFile:readStage36File}=await import("node:fs/promises");
  assert.deepEqual(await readStage36File(await stage36Export.path()),blue,"ear-right bytes must be the newer blue PNG after the stale red decode finishes");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage36OriginalCreateImageBitmap;});
  // Stage 40: a rejected same-bone file must not cancel an already-valid import still decoding.
  await page.evaluate(()=>{
    window.__stage40OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage40Started=false;window.__stage40Release=null;
    window.__stage40Gate=new Promise(resolve=>{window.__stage40Release=resolve;});
    window.createImageBitmap=async function(source,...args){
      if(source?.name==="root.png"&&!window.__stage40Started){window.__stage40Started=true;await window.__stage40Gate;}
      return window.__stage40OriginalCreateImageBitmap.call(this,source,...args);
    };
  });
  await page.locator("#layer-files").setInputFiles({name:"root.png",mimeType:"image/png",buffer:blue});
  await page.waitForFunction(()=>window.__stage40Started===true,{timeout:10000});
  await page.locator("#layer-files").setInputFiles({name:"root.png",mimeType:"image/png",buffer:small});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("尺寸 16×16"),{timeout:10000});
  await page.evaluate(()=>window.__stage40Release());
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("成功导入 1 层"),{timeout:10000});
  const stage40Pixel=await page.locator("#preview").evaluate(c=>Array.from(c.getContext("2d").getImageData(0,0,1,1).data));
  assert.deepEqual(stage40Pixel,[0,0,255,255],"a rejected same-bone import must not cancel an earlier valid in-flight PNG");
  // Blue pelvis/ear-right cover root in the composite, so prove root itself
  // committed by exporting the selected layer's exact bytes.
  assert.equal(await page.locator("#selected-name").innerText(),"root");
  const stage40ExportPromise=page.waitForEvent("download",{timeout:15000});
  await page.locator("#export-selected-layer").click();
  const stage40Export=await stage40ExportPromise;
  assert.equal(stage40Export.suggestedFilename(),"root.png");
  const {readFile:readStage40File}=await import("node:fs/promises");
  assert.deepEqual(await readStage40File(await stage40Export.path()),blue,"root bytes must be the valid blue PNG after the rejected candidate");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage40OriginalCreateImageBitmap;});
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#layer-files").setInputFiles({name:"root.png",mimeType:"image/png",buffer:red});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("成功导入 1 层"),{timeout:10000});
  await page.getByRole("button",{name:"ear-right",exact:true}).click();
  await page.locator("#remove-layer").click();
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="4 / 35 层");
  await page.getByRole("button",{name:"root",exact:true}).click();
  await page.locator("#inspect-selected-layer").click();
  await page.waitForFunction(()=>document.querySelector("#layer-qa-result")?.textContent.includes("整张画布完全不透明"));
  assert.match(await page.locator("#layer-qa-result").innerText(),/透明 0（0\.00%），半透明 0，不透明 1,572,516/,"opaque fixture should report exact alpha distribution");
  // Validate a mixed-alpha fixture: one transparent, one half-transparent, one opaque pixel.
  await page.getByRole("button",{name:"chest",exact:true}).click();
  await page.locator("#inspect-selected-layer").click();
  await page.waitForFunction(()=>document.querySelector("#layer-qa-result")?.textContent.includes("半透明像素"));
  assert.match(await page.locator("#layer-qa-result").innerText(),/透明 1,572,514（100\.00%），半透明 1，不透明 1/,"mixed fixture should count transparent, partial and opaque pixels exactly");
  assert.match(await page.locator("#layer-qa-result").innerText(),/非透明边界：1000,0 — 1001,0/,"mixed fixture should report the exact non-transparent bounding box");
  // Validate a fully empty fixture and its empty bounding-box result.
  await page.getByRole("button",{name:"head",exact:true}).click();
  await page.locator("#inspect-selected-layer").click();
  await page.waitForFunction(()=>document.querySelector("#layer-qa-result")?.textContent.includes("警告：空图层"));
  assert.match(await page.locator("#layer-qa-result").innerText(),/透明 1,572,516（100\.00%），半透明 0，不透明 0/,"empty fixture should report every pixel as transparent");
  assert.match(await page.locator("#layer-qa-result").innerText(),/非透明边界：无非透明像素/,"empty fixture should not invent a bounding box");
  // Restore the original top-layer selection so the z-order test starts from its expected state.
  await page.getByRole("button",{name:"pelvis",exact:true}).click();

  let pixel=await page.locator("#preview").evaluate(c=>Array.from(c.getContext("2d").getImageData(0,0,1,1).data));
  assert.deepEqual(pixel,[0,0,255,255],"later z-order layer should appear above root");
  await page.locator("#pivot-x").fill("600");
  await page.locator("#pivot-x").dispatchEvent("change");
  assert.equal(await page.locator("#pivot-x").inputValue(),"600");
  await page.locator("#move-up").click();
  pixel=await page.locator("#preview").evaluate(c=>Array.from(c.getContext("2d").getImageData(0,0,1,1).data));
  assert.deepEqual(pixel,[255,0,0,255],"moving root above pelvis should update composite order");
  await page.locator('[aria-label="root 可见"]').uncheck();
  pixel=await page.locator("#preview").evaluate(c=>Array.from(c.getContext("2d").getImageData(0,0,1,1).data));
  assert.deepEqual(pixel,[0,0,255,255],"visibility toggle should update composite");
  // Use a bone with no imported fixture so the editor initializes from the master portrait.
  await page.getByRole("button",{name:"neck",exact:true}).click();
  const masterSample=await page.evaluate(async()=>{
    const response=await fetch("./assets/银白龙姬与云灵伙伴(2).png");
    const bitmap=await createImageBitmap(await response.blob());
    const canvas=document.createElement("canvas");canvas.width=1254;canvas.height=1254;
    const context=canvas.getContext("2d",{willReadFrequently:true});context.drawImage(bitmap,0,0,1254,1254);bitmap.close();
    const data=context.getImageData(0,0,1254,1254).data;
    let best=null,bestDistance=Infinity;
    for(let y=0;y<1254;y++)for(let x=0;x<1254;x++){
      const offset=(y*1254+x)*4;
      if(data[offset+3]>200){
        const distance=(x-627)**2+(y-627)**2;
        if(distance<bestDistance){bestDistance=distance;best={x,y,alpha:data[offset+3]};}
      }
    }
    return best;
  });
  assert.ok(masterSample,"master portrait must contain at least one opaque pixel for mask editing");
  // Stage 41: concurrent mask/master requests must share one master fetch and one owned bitmap.
  await page.evaluate(()=>{
    window.__stage41OriginalFetch=window.fetch.bind(window);
    window.__stage41MasterFetchCount=0;window.__stage41ReleaseMaster=null;
    window.__stage41MasterGate=new Promise(resolve=>{window.__stage41ReleaseMaster=resolve;});
    window.fetch=async function(input,...args){
      if(String(input).includes("银白龙姬与云灵伙伴(2).png")){
        window.__stage41MasterFetchCount++;
        await window.__stage41MasterGate;
      }
      return window.__stage41OriginalFetch(input,...args);
    };
  });
  await page.locator("#load-mask-source").click();
  await page.locator("#load-mask-source").click();
  await page.waitForFunction(()=>window.__stage41MasterFetchCount===1,{timeout:10000});
  await page.evaluate(()=>window.__stage41ReleaseMaster());
  await page.waitForFunction(()=>document.querySelector("#mask-save")?.disabled===false,{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage41MasterFetchCount),1,"concurrent mask loads must share one master artwork fetch");
  await page.evaluate(()=>{window.fetch=window.__stage41OriginalFetch;});
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#load-mask-source").click();
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 neck 的遮罩草稿"),{timeout:10000});
  const previewCanvasBefore=await page.locator("#mask-preview").evaluate(c=>c.toDataURL("image/png"));
  await page.locator("button[data-mask-background=light]").click();
  assert.equal(await page.locator(".mask-canvas-wrap").getAttribute("data-mask-background"),"light","light preview background should be selected");
  assert.equal(await page.locator("button[data-mask-background=light]").getAttribute("aria-pressed"),"true");
  await page.locator("button[data-mask-background=dark]").click();
  assert.equal(await page.locator(".mask-canvas-wrap").getAttribute("data-mask-background"),"dark","dark preview background should be selected");
  await page.locator("button[data-mask-background=checker]").click();
  assert.equal(await page.locator("#mask-preview").evaluate(c=>c.toDataURL("image/png")),previewCanvasBefore,"preview background switching must not alter mask canvas pixels");
  let maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.ok(maskAlpha>200,"master portrait should initialize an opaque mask draft at a verified source pixel");
  await page.locator("#mask-brush-size").evaluate(el=>{el.value="80";el.dispatchEvent(new Event("input",{bubbles:true}));});
  const maskBox=await page.locator("#mask-preview").boundingBox();
  const px=maskBox.x+(masterSample.x/1254)*maskBox.width,py=maskBox.y+(masterSample.y/1254)*maskBox.height;
  await page.mouse.move(px,py);await page.mouse.down();await page.mouse.up();
  maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.equal(maskAlpha,0,"eraser should clear alpha in the selected bone mask");
  await page.locator("#mask-undo").click();
  maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.ok(maskAlpha>200,"undo should restore pixels removed by the eraser");
  await page.locator("#mask-redo").click();
  maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.equal(maskAlpha,0,"redo should reapply the eraser stroke");
  await page.locator("#mask-restore").click();
  await page.mouse.move(px,py);await page.mouse.down();await page.mouse.up();
  maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.ok(maskAlpha>200,"restore brush should recover original master pixels");
  await page.locator("#mask-undo").click();
  maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.equal(maskAlpha,0,"undo should reverse the restore stroke");
  const requestedSaveBeforeRedo=Number(await page.locator("html").getAttribute("data-mask-save-requested-version")||0);
  await page.locator("#mask-redo").click();
  await page.waitForFunction(previous=>Number(document.documentElement.dataset.maskSavedVersion||0)>previous,requestedSaveBeforeRedo,{timeout:10000});
  maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.ok(maskAlpha>200,"redo should reapply the restore stroke");
  // Stage 67: an interrupted pointer stroke must roll back atomically and must not autosave partial edits.
  await page.locator("#mask-erase").click();
  const requestedBeforeCancel=Number(await page.locator("html").getAttribute("data-mask-save-requested-version")||0);
  await page.evaluate(()=>{
    window.__stage67PointerId=null;
    document.querySelector("#mask-preview").addEventListener("pointerdown",event=>{window.__stage67PointerId=event.pointerId;},{once:true});
  });
  await page.mouse.move(px,py);await page.mouse.down();
  maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.equal(maskAlpha,0,"the interrupted eraser stroke should have changed the draft before cancellation");
  await page.evaluate(()=>{
    document.querySelector("#mask-preview").dispatchEvent(new PointerEvent("pointercancel",{bubbles:true,pointerId:window.__stage67PointerId}));
  });
  await page.mouse.up();
  maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.ok(maskAlpha>200,"pointer cancellation must restore the exact pre-stroke mask pixels");
  await delay(150);
  assert.equal(Number(await page.locator("html").getAttribute("data-mask-save-requested-version")||0),requestedBeforeCancel,"a cancelled stroke must not enqueue an autosave");
  // Stage 33: rapid bone changes must leave the latest requested mask selected.
  await page.getByRole("button",{name:"ear-left",exact:true}).click();
  await page.getByRole("button",{name:"ear-right",exact:true}).click();
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 ear-right 的遮罩草稿"),{timeout:10000});
  assert.equal(await page.locator("#selected-name").innerText(),"尚未选择图层","unimported bone selection remains independent of imported layer settings");
  // Return to neck, then switch away while its asynchronous PNG save is in flight.
  await page.getByRole("button",{name:"neck",exact:true}).click();
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 neck 的遮罩草稿"),{timeout:10000});
  await page.locator("#mask-save").click();
  await page.getByRole("button",{name:"spine",exact:true}).click();
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="5 / 35 层",{timeout:10000});
  assert.equal(await page.locator('[aria-label="spine 可见"]').isDisabled(),true,"saving neck after a selection change must not create or overwrite the spine layer");
  assert.equal(await page.locator('[aria-label="neck 可见"]').isDisabled(),false,"the completed asynchronous save must update its originally captured neck bone");
  await page.waitForFunction(async(p)=>{
    const open=indexedDB.open("dragon-portrait-mask-drafts",1);
    const db=await new Promise((resolve,reject)=>{open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);});
    const saved=await new Promise((resolve,reject)=>{const request=db.transaction("drafts","readonly").objectStore("drafts").get("neck");request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    if(!saved?.blob)return false;
    const bitmap=await createImageBitmap(saved.blob);
    const canvas=document.createElement("canvas");canvas.width=1254;canvas.height=1254;
    const context=canvas.getContext("2d");context.drawImage(bitmap,0,0);bitmap.close();
    return context.getImageData(p.x,p.y,1,1).data[3]>200;
  },masterSample,{timeout:10000});
  await page.reload({waitUntil:"networkidle"});
  await page.getByRole("button",{name:"neck",exact:true}).click();
  await page.locator("#load-mask-source").click();
  await page.waitForFunction(()=>document.querySelector("#mask-save")?.disabled===false);
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("恢复本机自动保存版本"),{timeout:10000});
  maskAlpha=await page.locator("#mask-preview").evaluate((c,p)=>c.getContext("2d").getImageData(p.x,p.y,1,1).data[3],masterSample);
  assert.ok(maskAlpha>200,"mask draft should survive page reload via IndexedDB; restored center alpha="+maskAlpha);
  // Reload clears in-memory imported layers; restore the four fixtures before Stage 34.
  // The prior neck save was intentionally verified across reload via IndexedDB, not as an imported layer.
  await page.locator("#layer-files").setInputFiles(initialFixtures);
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="4 / 35 层",{timeout:10000});
  // Stage 34: removing a layer invalidates pending autosaves and deletes its persisted draft.
  await page.getByRole("button",{name:"ear-left",exact:true}).click();
  await page.locator("#load-mask-source").click();
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 ear-left 的遮罩草稿"),{timeout:10000});
  await page.locator("#mask-save").click();
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="5 / 35 层",{timeout:10000});
  await page.locator("#remove-layer").click();
  await page.waitForFunction(async()=>{
    const request=indexedDB.open("dragon-portrait-mask-drafts",1);
    const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    const saved=await new Promise((resolve,reject)=>{const get=db.transaction("drafts","readonly").objectStore("drafts").get("ear-left");get.onsuccess=()=>resolve(get.result);get.onerror=()=>reject(get.error);});
    return !saved;
  },{timeout:10000});
  assert.equal(await page.locator("#canvas-count").innerText(),"4 / 35 层","removing a bone must remove its imported layer");
  assert.equal(await page.locator("#mask-save").isDisabled(),true,"removing the selected bone must disable saving its stale draft");
  // Stage 35: an in-flight manual save must not resurrect a layer or IndexedDB draft after removal.
  await page.locator("#layer-files").setInputFiles({name:"ear-right.png",mimeType:"image/png",buffer:red});
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="5 / 35 层");
  await page.getByRole("button",{name:"ear-right",exact:true}).click();
  await page.locator("#load-mask-source").click();
  await page.waitForFunction(()=>document.querySelector("#mask-save")?.disabled===false,{timeout:10000});
  await page.locator("#mask-save").click();
  await page.locator("#remove-layer").click();
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="4 / 35 层");
  await page.waitForFunction(async()=>{
    const request=indexedDB.open("dragon-portrait-mask-drafts",1);
    const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    const saved=await new Promise((resolve,reject)=>{const get=db.transaction("drafts","readonly").objectStore("drafts").get("ear-right");get.onsuccess=()=>resolve(get.result);get.onerror=()=>reject(get.error);});
    return !saved;
  },{timeout:10000});
  await delay(300);
  assert.equal(await page.locator("#canvas-count").innerText(),"4 / 35 层","late manual save must not resurrect a removed layer");
  assert.equal(await page.locator("#mask-save").isDisabled(),true,"removing during save must clear the active draft");
  // Reinitialize a fresh preview draft before testing pan; removal correctly clears the stale canvas.
  await page.locator("#load-mask-source").click();
  await page.waitForFunction(()=>document.querySelector("#mask-save")?.disabled===false,{timeout:10000});
  await page.locator("#mask-zoom-in").click();
  assert.equal(await page.locator("#mask-zoom-value").innerText(),"125%","zoom-in should update view scale");
  await page.locator("#mask-zoom-reset").click();
  assert.equal(await page.locator("#mask-zoom-value").innerText(),"100%","reset should restore default view");
  await page.locator("#mask-pan").click();
  assert.equal(await page.locator("#mask-pan").getAttribute("aria-pressed"),"true","pan mode should be selectable");
  const transformBefore=await page.locator("#mask-preview").evaluate(c=>getComputedStyle(c).transform);
  await page.mouse.move(px,py);await page.mouse.down();await page.mouse.move(px+36,py+24);await page.mouse.up();
  const transformAfter=await page.locator("#mask-preview").evaluate(c=>getComputedStyle(c).transform);
  assert.notEqual(transformAfter,transformBefore,"pan drag should translate the mask canvas");
  await page.locator("#mask-pan").click();
  // Page reload intentionally clears in-memory layers; restore the two fixtures before testing rejection.
  await page.reload({waitUntil:"networkidle"});
  await page.locator("#layer-files").setInputFiles([
    {name:"root.png",mimeType:"image/png",buffer:red},
    {name:"pelvis.png",mimeType:"image/png",buffer:blue}
  ]);
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="2 / 35 层");
  await page.locator("#layer-files").setInputFiles({name:"head.png",mimeType:"image/png",buffer:small});
  await page.waitForFunction(()=>{const text=document.querySelector("#notice")?.textContent||"";return text.includes("尺寸 16×16")||text.includes("无法解码")||text.includes("文件名不匹配");});
  const rejectionNotice=await page.locator("#notice").innerText();
  assert.match(rejectionNotice,/尺寸 16×16/,"wrong-sized image should be rejected with its actual dimensions; notice: "+rejectionNotice);
  assert.equal(await page.locator("#canvas-count").innerText(),"2 / 35 层","wrong-sized image must not be accepted");
  const bones=["spine","chest","neck","head","ear-left","ear-right","horn-left","horn-right","hair-back","hair-side-left","hair-side-right","hair-bang-left","hair-bang-right","arm-left","forearm-left","hand-left","arm-right","forearm-right","hand-right","leg-left","shin-left","foot-left","leg-right","shin-right","foot-right","tail-base","tail-mid","tail-tip","wing-left","wing-right","skirt-left","skirt-right","companion"];
  const rigBones=["root","pelvis",...bones];
  await page.locator("#layer-files").setInputFiles(bones.map(name=>({name:name+".png",mimeType:"image/png",buffer:name==="chest"?mixed:red})));
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="35 / 35 层");
  assert.equal(await page.locator("#export-manifest").isDisabled(),false,"manifest export should unlock only after all 35 layers exist");
  await page.getByRole("button",{name:"root",exact:true}).click();
  await page.locator("#pivot-x").fill("123");await page.locator("#pivot-x").dispatchEvent("change");
  await page.locator("#pivot-y").fill("456");await page.locator("#pivot-y").dispatchEvent("change");
  assert.equal(await page.locator("#pivot-reviewed").isChecked(),false,"changing either pivot coordinate must clear manual review");
  await page.locator("#pivot-reviewed").check();
  assert.equal(await page.locator("#pivot-reviewed").isChecked(),true,"manual pivot review should be selectable per bone");
  await page.locator("#pivot-x").fill("124");await page.locator("#pivot-x").dispatchEvent("change");
  assert.equal(await page.locator("#pivot-reviewed").isChecked(),false,"editing pivot X after review must clear the review flag");
  await page.locator("#pivot-x").fill("123");await page.locator("#pivot-x").dispatchEvent("change");
  await page.locator("#pivot-reviewed").check();
  // Preserve non-default visibility and opacity in the portable ZIP manifest.
  await page.getByRole("button",{name:"pelvis",exact:true}).click();
  await page.locator("#layer-opacity").fill("35");
  await page.locator("#layer-opacity").dispatchEvent("input");
  assert.equal(await page.locator("#opacity-value").innerText(),"35%");
  await page.getByRole("button",{name:"root",exact:true}).click();
  await page.locator('[aria-label="root 可见"]').uncheck();
  assert.equal(await page.locator('[aria-label="root 可见"]').isChecked(),false,"root visibility fixture should be hidden before backup");
  const zipPromise=page.waitForEvent("download");
  await page.locator("#export-zip").click();
  const zipDownload=await zipPromise,zipPath=await zipDownload.path();
  const {readFile}=await import("node:fs/promises");
  const zip=await readFile(zipPath);
  assert.equal(zip.readUInt32LE(0),0x04034b50,"ZIP must begin with a valid local file header");
  assert.ok(zip.includes(Buffer.from("assets/portrait-layers/root.png")),"ZIP should preserve the manifest's asset directory layout");
  // Parse stored ZIP local records and verify every exported layer preserves its source PNG bytes.
  const zipEntries=new Map();
  for(let offset=0;offset+30<=zip.length&&zip.readUInt32LE(offset)===0x04034b50;){
    const method=zip.readUInt16LE(offset+8),compressedSize=zip.readUInt32LE(offset+18),nameLength=zip.readUInt16LE(offset+26),extraLength=zip.readUInt16LE(offset+28);
    const name=zip.subarray(offset+30,offset+30+nameLength).toString("utf8");
    const dataStart=offset+30+nameLength+extraLength;
    assert.equal(method,0,"ZIP fixture should use stored entries for byte-exact comparison");
    zipEntries.set(name,zip.subarray(dataStart,dataStart+compressedSize));
    offset=dataStart+compressedSize;
  }
  for(const bone of bones){
    const entry=zipEntries.get("assets/portrait-layers/"+bone+".png");
    assert.ok(entry,"ZIP should contain "+bone+".png");
    assert.deepEqual(entry,bone==="chest"?mixed:red,"ZIP must preserve every source byte for "+bone+".png");
  }
  // Validate the ZIP central directory, end record, CRC-32 values, and embedded draft manifest.
  const crc32=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};

  const buildStoredZip=entries=>{
    const locals=[],centrals=[];let offset=0;
    for(const [name,dataValue] of entries){
      const nameBytes=Buffer.from(name,"utf8"),data=Buffer.from(dataValue),crc=crc32(data);
      const local=Buffer.alloc(30+nameBytes.length+data.length);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(0x0800,6);local.writeUInt32LE(crc,14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(nameBytes.length,26);nameBytes.copy(local,30);data.copy(local,30+nameBytes.length);locals.push(local);
      const central=Buffer.alloc(46+nameBytes.length);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x0800,8);central.writeUInt32LE(crc,16);central.writeUInt32LE(data.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(nameBytes.length,28);central.writeUInt32LE(offset,42);nameBytes.copy(central,46);centrals.push(central);offset+=local.length;
    }
    const directorySize=centrals.reduce((sum,item)=>sum+item.length,0),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(directorySize,12);end.writeUInt32LE(offset,16);
    return Buffer.concat([...locals,...centrals,end]);
  };
  let eocd=-1;
  for(let i=zip.length-22;i>=Math.max(0,zip.length-65557);i--){if(zip.readUInt32LE(i)===0x06054b50){eocd=i;break;}}
  assert.notEqual(eocd,-1,"ZIP must contain an end-of-central-directory record");
  const entryCount=zip.readUInt16LE(eocd+10),centralSize=zip.readUInt32LE(eocd+12),centralOffset=zip.readUInt32LE(eocd+16);
  assert.equal(entryCount,36,"ZIP should contain 35 PNG layers and one draft manifest");
  assert.equal(centralOffset+centralSize,eocd,"central directory bounds should meet the end record exactly");
  let centralCursor=centralOffset;const centralNames=new Set();
  for(let i=0;i<entryCount;i++){
    assert.equal(zip.readUInt32LE(centralCursor),0x02014b50,"each central-directory entry must have a valid signature");
    const crc=zip.readUInt32LE(centralCursor+16),compressed=zip.readUInt32LE(centralCursor+20),uncompressed=zip.readUInt32LE(centralCursor+24);
    const nameLength=zip.readUInt16LE(centralCursor+28),extra=zip.readUInt16LE(centralCursor+30),comment=zip.readUInt16LE(centralCursor+32),localOffset=zip.readUInt32LE(centralCursor+42);
    const name=zip.subarray(centralCursor+46,centralCursor+46+nameLength).toString("utf8");
    assert.equal(centralNames.has(name),false,"ZIP entry names must be unique: "+name);centralNames.add(name);
    assert.equal(zip.readUInt32LE(localOffset),0x04034b50,"central entry must point to a valid local record: "+name);
    assert.equal(zip.readUInt32LE(localOffset+14),crc,"local and central CRC-32 must match: "+name);
    assert.equal(zip.readUInt32LE(localOffset+18),compressed,"local and central compressed sizes must match: "+name);
    assert.equal(compressed,uncompressed,"stored ZIP entry sizes must match: "+name);
    const localNameLength=zip.readUInt16LE(localOffset+26),localExtraLength=zip.readUInt16LE(localOffset+28);
    const dataStart=localOffset+30+localNameLength+localExtraLength,data=zip.subarray(dataStart,dataStart+compressed);
    assert.equal(crc32(data),crc,"ZIP entry CRC-32 must validate: "+name);
    assert.equal(data.length,uncompressed,"ZIP entry data length must match central directory: "+name);
    centralCursor+=46+nameLength+extra+comment;
  }
  assert.equal(centralCursor,centralOffset+centralSize,"central-directory entries must consume the declared directory size");
  const draftBytes=zipEntries.get("portrait-layers.draft.json");
  assert.ok(draftBytes,"ZIP must include the portable draft manifest");
  const draft=JSON.parse(draftBytes.toString("utf8"));
  assert.deepEqual(draft.canvas,{width:1254,height:1254},"draft manifest canvas dimensions must be preserved");
  assert.equal(draft.status,"all-images-present-pivots-unverified","draft manifest must not claim pivots are verified");
  assert.equal(draft.layers[0].pivotReviewed,true,"ZIP draft must persist the selected bone's manual pivot review flag");
  assert.equal(draft.layers[1].pivotReviewed,false,"unreviewed bones must remain explicitly unreviewed in ZIP draft");
  assert.equal(draft.layers.length,35,"draft manifest must describe all 35 bones");
  assert.equal(draft.layers[0].visible,false,"manifest should persist hidden root visibility");
  assert.equal(draft.layers[0].opacity,1,"manifest should persist root opacity");
  assert.equal(draft.layers[1].visible,true,"manifest should persist visible pelvis state");
  assert.equal(draft.layers[1].opacity,0.35,"manifest should persist pelvis opacity");
  assert.equal(rigBones.length,35,"smoke fixture must cover the complete 35-bone rig");
  for(let i=0;i<rigBones.length;i++){
    const layer=draft.layers[i];
    assert.equal(layer.bone,rigBones[i],"manifest bone order must match the editor rig at index "+i);
    assert.equal(layer.src,"./assets/portrait-layers/"+rigBones[i]+".png","manifest asset path must match its ZIP PNG entry");
    assert.equal(layer.width,1254);assert.equal(layer.height,1254);
    assert.equal(layer.zIndex,i,"manifest z-order must be explicit and stable");
    assert.equal(layer.available,true,"manifest must mark every imported layer available");
  }
  // Stage 38: ZIP export must use one click-time snapshot despite edits during async Blob reads.
  await page.evaluate(()=>{
    window.__stage38OriginalBlobArrayBuffer=Blob.prototype.arrayBuffer;
    window.__stage38ExportReadStarted=false;
    window.__stage38ReleaseExportRead=null;
    window.__stage38ExportReadGate=new Promise(resolve=>{window.__stage38ReleaseExportRead=resolve;});
    Blob.prototype.arrayBuffer=async function(...args){
      if(this.type==="image/png"&&!window.__stage38ExportReadStarted){
        window.__stage38ExportReadStarted=true;
        await window.__stage38ExportReadGate;
      }
      return window.__stage38OriginalBlobArrayBuffer.apply(this,args);
    };
  });
  const snapshotExportPromise=page.waitForEvent("download");
  await page.locator("#export-zip").click();
  await page.waitForFunction(()=>window.__stage38ExportReadStarted===true,{timeout:10000});
  await page.getByRole("button",{name:"root",exact:true}).click();
  await page.locator("#pivot-x").fill("999");await page.locator("#pivot-x").dispatchEvent("change");
  // The import handler writes this notice only after the decoded layer is committed and render() completes.
  await page.locator("#notice").evaluate(node=>{node.textContent="";});
  await page.locator("#layer-files").setInputFiles({name:"root.png",mimeType:"image/png",buffer:blue});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("成功导入 1 层"),{timeout:10000});
  await page.evaluate(()=>window.__stage38ReleaseExportRead());
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.startsWith("ZIP 导出失败：")||document.querySelector("#notice")?.textContent.includes("ZIP 已生成"),{timeout:15000});
  const snapshotNotice=await page.locator("#notice").innerText();
  assert.match(snapshotNotice,/ZIP 已生成/,"snapshot ZIP export should finish successfully; notice: "+snapshotNotice);
  const snapshotDownload=await snapshotExportPromise;
  const snapshotZip=await readFile(await snapshotDownload.path());
  const snapshotEntries=new Map();
  for(let offset=0;offset+30<=snapshotZip.length&&snapshotZip.readUInt32LE(offset)===0x04034b50;){
    const size=snapshotZip.readUInt32LE(offset+18),nameLength=snapshotZip.readUInt16LE(offset+26),extraLength=snapshotZip.readUInt16LE(offset+28);
    const name=snapshotZip.subarray(offset+30,offset+30+nameLength).toString("utf8"),start=offset+30+nameLength+extraLength;
    snapshotEntries.set(name,snapshotZip.subarray(start,start+size));offset=start+size;
  }
  assert.deepEqual(snapshotEntries.get("assets/portrait-layers/root.png"),red,"ZIP export must retain click-time root PNG bytes when a newer PNG is imported during encoding");
  const snapshotManifest=JSON.parse(snapshotEntries.get("portrait-layers.draft.json").toString("utf8"));
  assert.equal(snapshotManifest.layers[0].pivotX,123,"ZIP manifest must retain click-time pivot when the user edits it during encoding");
  assert.equal(snapshotManifest.layers[0].visible,false,"ZIP manifest must retain click-time visibility metadata");
  await page.evaluate(()=>{Blob.prototype.arrayBuffer=window.__stage38OriginalBlobArrayBuffer;});
  // Stage 39: replacing a PNG must invalidate the old in-memory mask draft, history, and persisted draft.
  await page.getByRole("button",{name:"root",exact:true}).click();
  await page.locator("#load-mask-source").click();
  await page.waitForFunction(()=>document.querySelector("#mask-save")?.disabled===false,{timeout:10000});
  // Isolate root in the composite so no higher layer can mask its pixel.
  const stage39Visibility=await page.locator('[aria-label$=" 可见"]').evaluateAll(nodes=>nodes.map(node=>({label:node.getAttribute("aria-label"),checked:node.checked})));
  for(const item of stage39Visibility){
    const toggle=page.locator('[aria-label="'+item.label+'"]');
    if(item.label==="root 可见")await toggle.check();else await toggle.uncheck();
  }
  await page.waitForFunction(()=>{const c=document.querySelector("#preview");if(!c)return false;const d=c.getContext("2d").getImageData(0,0,1,1).data;return d[0]===0&&d[1]===0&&d[2]===255&&d[3]===255;},{timeout:10000});
  // The previous ZIP import already set this marker to "root". Clear it so
  // the following wait proves this replacement's asynchronous mask cleanup.
  await page.evaluate(()=>{delete document.documentElement.dataset.maskInvalidatedBone;});
  await page.locator("#layer-files").setInputFiles({name:"root.png",mimeType:"image/png",buffer:red});
  await page.waitForFunction(()=>{const c=document.querySelector("#preview");if(!c)return false;const d=c.getContext("2d").getImageData(0,0,1,1).data;return d[0]===255&&d[1]===0&&d[2]===0&&d[3]===255;},{timeout:10000});
  await page.waitForFunction(()=>document.documentElement.dataset.maskInvalidatedBone==="root",{timeout:10000});
  assert.equal(await page.locator("#mask-save").isDisabled(),true,"replacing a layer must disable its stale mask draft save action");
  assert.equal(await page.locator("#mask-undo").isDisabled(),true,"replacing a layer must clear stale mask undo history");
  assert.equal(await page.locator("#mask-redo").isDisabled(),true,"replacing a layer must clear stale mask redo history");
  await page.locator("#load-mask-source").click();
  await page.waitForFunction(()=>document.querySelector("#mask-save")?.disabled===false,{timeout:10000});
  await page.locator("#mask-save").click();
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已保存 root 的透明 PNG"),{timeout:15000});
  const refreshedRootExportPromise=page.waitForEvent("download");
  await page.locator("#export-selected-layer").click();
  const refreshedRootExport=await refreshedRootExportPromise;
  const refreshedRootBytes=await readFile(await refreshedRootExport.path());
  const refreshedRootPixel=await page.evaluate(async base64=>{
    const binary=atob(base64),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
    const bitmap=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
    const canvas=document.createElement("canvas");canvas.width=1254;canvas.height=1254;
    const ctx=canvas.getContext("2d");ctx.drawImage(bitmap,0,0);bitmap.close();
    return Array.from(ctx.getImageData(0,0,1,1).data);
  },refreshedRootBytes.toString("base64"));
  assert.deepEqual(refreshedRootPixel,[255,0,0,255],"saving a freshly loaded mask after replacement must preserve the new red PNG, not stale blue draft pixels");
  for(const item of stage39Visibility){
    const toggle=page.locator('[aria-label="'+item.label+'"]');
    if(item.checked)await toggle.check();else await toggle.uncheck();
  }
  // Restore the ZIP into a deliberately damaged in-memory editor state and verify full recovery.
  await page.locator("#remove-layer").click();
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="34 / 35 层");
  // Stage 37: a newer single-PNG import must cancel a ZIP restore still decoding its staged batch.
  await page.evaluate(()=>{
    window.__stage37OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage37ZipDecodeStarted=false;
    window.__stage37ReleaseZipDecode=null;
    window.__stage37ZipDecodeGate=new Promise(resolve=>{window.__stage37ReleaseZipDecode=resolve;});
    window.createImageBitmap=async function(source,...args){
      if(source instanceof Blob&&source.type==="image/png"&&!window.__stage37ZipDecodeStarted){
        window.__stage37ZipDecodeStarted=true;
        await window.__stage37ZipDecodeGate;
      }
      return window.__stage37OriginalCreateImageBitmap.call(this,source,...args);
    };
  });
  const previousZipNotice=await page.locator("#notice").innerText();
  await page.locator("#import-zip").setInputFiles({name:"delayed-roundtrip.zip",mimeType:"application/zip",buffer:zip});
  await page.waitForFunction(()=>window.__stage37ZipDecodeStarted===true,{timeout:10000});
  await page.locator("#layer-files").setInputFiles({name:"root.png",mimeType:"image/png",buffer:blue});
  await page.waitForFunction(()=>document.querySelector("#canvas-count")?.textContent==="35 / 35 层",{timeout:10000});
  await page.evaluate(()=>window.__stage37ReleaseZipDecode());
  await page.waitForFunction(previous=>{const text=document.querySelector("#notice")?.textContent||"";return text!==previous&&text.includes("ZIP 导入失败：ZIP 导入已被更新的 PNG/ZIP 导入请求取消");},previousZipNotice,{timeout:10000});
  await page.waitForFunction(()=>document.querySelector("#import-zip")?.value==="",{timeout:10000});
  await page.getByRole("button",{name:"root",exact:true}).click();
  const latestRootExportPromise=page.waitForEvent("download");
  await page.locator("#export-selected-layer").click();
  const latestRootExport=await latestRootExportPromise;
  assert.deepEqual(await readFile(await latestRootExport.path()),blue,"cancelled ZIP must not overwrite the newer standalone root PNG");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","cancelled ZIP must preserve the newer standalone import and all other layers");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage37OriginalCreateImageBitmap;});
  await page.waitForFunction(()=>document.querySelector("#import-zip")?.value==="",{timeout:10000});
  const beforeSuccessfulRoundtrip=await page.locator("#notice").innerText();
  await page.locator("#import-zip").setInputFiles({name:"roundtrip.zip",mimeType:"application/zip",buffer:zip});
  await page.waitForFunction(previous=>{const notice=document.querySelector("#notice")?.textContent||"";return notice!==previous&&notice.includes("ZIP 备份恢复完成")&&document.querySelector("#canvas-count")?.textContent==="35 / 35 层";},beforeSuccessfulRoundtrip,{timeout:15000});
  assert.equal(await page.locator("#selected-name").innerText(),"root","successful ZIP restore should select the first canonical bone");
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","ZIP restore should expose the restored root pivot X immediately");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","ZIP restore should expose the restored root pivot Y immediately");
  assert.equal(await page.locator("#pivot-reviewed").isChecked(),true,"ZIP restore should recover the manual pivot review flag");
  assert.equal(await page.locator('[aria-label="root 可见"]').isChecked(),false,"ZIP restore should preserve hidden root visibility");
  assert.equal(await page.locator("#layer-list .layer-row.selected button").innerText(),"root","layer-list selection should match the restored selected bone");
  assert.match(await page.locator("#notice").innerText(),/ZIP 备份恢复完成/,"ZIP restore should report a successful recovery before subsequent UI actions");
  await page.getByRole("button",{name:"pelvis",exact:true}).click();
  assert.equal(await page.locator("#layer-opacity").inputValue(),"35","ZIP restore should preserve pelvis opacity in the settings control");
  assert.equal(await page.locator("#opacity-value").innerText(),"35%","opacity label should match restored layer metadata");
  await page.getByRole("button",{name:"root",exact:true}).click();
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","ZIP restore should recover root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","ZIP restore should recover root pivot Y");
  // Stage 30: legacy manifests omit visibility/opacity and must restore safe defaults.
  const legacyManifest={...draft,layers:draft.layers.map(({visible,opacity,pivotReviewed,...layer})=>layer)};
  const legacyEntries=[...zipEntries.entries()].map(([name,data])=>[name,name==="portrait-layers.draft.json"?Buffer.from(JSON.stringify(legacyManifest),"utf8"):data]);
  const legacyZip=buildStoredZip(legacyEntries);
  await page.locator("#import-zip").setInputFiles({name:"legacy-no-layer-state.zip",mimeType:"application/zip",buffer:legacyZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 备份恢复完成")&&document.querySelector('[aria-label="root 可见"]')?.checked===true,{timeout:10000});
  assert.equal(await page.locator('[aria-label="root 可见"]').isChecked(),true,"legacy ZIP without visibility must default to visible");
  await page.getByRole("button",{name:"pelvis",exact:true}).click();
  assert.equal(await page.locator("#layer-opacity").inputValue(),"100","legacy ZIP without opacity must default to 100 percent");
  assert.equal(await page.locator("#opacity-value").innerText(),"100%","legacy opacity default label must match the control");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-reviewed").isChecked(),false,"legacy ZIP without pivotReviewed must default to unreviewed");
  // Let the earlier ZIP download's intentionally delayed temporary URL revoke finish before auditing layer ownership.
  await delay(1700);
  // Stage 32: successful replacement releases every resource owned by the previous live session.
  await page.evaluate(()=>{
    window.__stage32ResourceAudit={revoked:[],closed:[]};
    window.__stage32OriginalRevoke=URL.revokeObjectURL;
    URL.revokeObjectURL=function(url){window.__stage32ResourceAudit.revoked.push(url);return window.__stage32OriginalRevoke.call(this,url);};
    window.__stage32OriginalBitmapClose=ImageBitmap.prototype.close;
    ImageBitmap.prototype.close=function(){window.__stage32ResourceAudit.closed.push(this);return window.__stage32OriginalBitmapClose.call(this);};
  });
  // Restore the current-format archive before testing malformed optional state fields.
  await page.locator("#import-zip").setInputFiles({name:"current-format-reset.zip",mimeType:"application/zip",buffer:zip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 备份恢复完成")&&document.querySelector('[aria-label="root 可见"]')?.checked===false,{timeout:10000});
  const replacementAudit=await page.evaluate(()=>{
    URL.revokeObjectURL=window.__stage32OriginalRevoke;
    ImageBitmap.prototype.close=window.__stage32OriginalBitmapClose;
    return {revoked:window.__stage32ResourceAudit.revoked,closed:window.__stage32ResourceAudit.closed.length};
  });
  assert.equal(replacementAudit.revoked.length,35,"successful ZIP replacement must revoke all 35 previous layer object URLs");
  assert.equal(new Set(replacementAudit.revoked).size,35,"successful ZIP replacement must revoke each previous layer URL exactly once");
  assert.equal(replacementAudit.closed,35,"successful ZIP replacement must close all 35 previous layer bitmaps");
  const mutateManifest=mutate=>{
    const entries=[...zipEntries.entries()].map(([name,data])=>[name,name==="portrait-layers.draft.json"?Buffer.from(JSON.stringify(mutate(JSON.parse(data.toString("utf8")))),"utf8"):data]);
    return buildStoredZip(entries);
  };
  const falseReviewedStatusZip=mutateManifest(manifest=>{manifest.status="all-images-present-pivots-reviewed";return manifest;});
  await page.locator("#import-zip").setInputFiles({name:"false-reviewed-status.zip",mimeType:"application/zip",buffer:falseReviewedStatusZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：清单声明 Pivot 已全部复核，但存在未复核图层"));
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","a false all-reviewed ZIP claim must preserve the existing session");
  const invalidPivotReviewZip=mutateManifest(manifest=>{manifest.layers[0].pivotReviewed="true";return manifest;});
  await page.locator("#import-zip").setInputFiles({name:"invalid-pivot-review.zip",mimeType:"application/zip",buffer:invalidPivotReviewZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：Pivot 复核状态必须是布尔值：root"));
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","invalid pivot review metadata must preserve all current layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-reviewed").isChecked(),true,"invalid pivot review metadata must preserve the existing reviewed state");
  const invalidVisibleZip=mutateManifest(manifest=>{manifest.layers[0].visible="false";return manifest;});
  await page.locator("#import-zip").setInputFiles({name:"invalid-visible-state.zip",mimeType:"application/zip",buffer:invalidVisibleZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：图层可见状态格式无效：root"));
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","invalid visibility metadata must preserve all current layers");
  assert.equal(await page.locator('[aria-label="root 可见"]').isChecked(),false,"invalid visibility metadata must preserve the existing hidden root state");
  await page.getByRole("button",{name:"pelvis",exact:true}).click();
  assert.equal(await page.locator("#layer-opacity").inputValue(),"35","invalid visibility metadata must preserve the existing pelvis opacity");
  const invalidOpacityZip=mutateManifest(manifest=>{manifest.layers[1].opacity=1.5;return manifest;});
  await page.locator("#import-zip").setInputFiles({name:"invalid-opacity-state.zip",mimeType:"application/zip",buffer:invalidOpacityZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：图层透明度必须是 0 到 1 之间的有限数值：pelvis"));
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","invalid opacity metadata must preserve all current layers");
  assert.equal(await page.locator('[aria-label="root 可见"]').isChecked(),false,"invalid opacity metadata must preserve root visibility");
  await page.getByRole("button",{name:"pelvis",exact:true}).click();
  assert.equal(await page.locator("#layer-opacity").inputValue(),"35","invalid opacity metadata must preserve the existing pelvis opacity");
  // Stage 31: a late PNG decode failure must release earlier staged object URLs and preserve the live session.
  const brokenPng=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(brokenPng);brokenPng.writeUInt32BE(13,8);brokenPng.write("IHDR",12,"ascii");brokenPng.writeUInt32BE(1254,16);brokenPng.writeUInt32BE(1254,20);brokenPng[24]=8;brokenPng[25]=6;
  const lateDecodeFailureEntries=[...zipEntries.entries()].map(([name,data])=>[name,name==="assets/portrait-layers/pelvis.png"?brokenPng:data]);
  const lateDecodeFailureZip=buildStoredZip(lateDecodeFailureEntries);
  await page.evaluate(()=>{
    window.__stage31ObjectUrls={created:[],revoked:[]};
    window.__stage31OriginalCreate=URL.createObjectURL;window.__stage31OriginalRevoke=URL.revokeObjectURL;
    URL.createObjectURL=function(value){const url=window.__stage31OriginalCreate.call(this,value);window.__stage31ObjectUrls.created.push(url);return url;};
    URL.revokeObjectURL=function(url){window.__stage31ObjectUrls.revoked.push(url);return window.__stage31OriginalRevoke.call(this,url);};
  });
  const previousLateDecodeNotice=await page.locator("#notice").innerText();
  await page.locator("#import-zip").setInputFiles({name:"late-png-decode-failure.zip",mimeType:"application/zip",buffer:lateDecodeFailureZip});
  await page.waitForFunction(previous=>{const current=document.querySelector("#notice")?.textContent||"";return current.startsWith("ZIP 导入失败：")&&current!==previous;},previousLateDecodeNotice,{timeout:10000});
  const resourceAudit=await page.evaluate(()=>{
    URL.createObjectURL=window.__stage31OriginalCreate;URL.revokeObjectURL=window.__stage31OriginalRevoke;
    return {created:window.__stage31ObjectUrls.created,revoked:window.__stage31ObjectUrls.revoked};
  });
  assert.equal(resourceAudit.created.length,1,"first staged layer should allocate exactly one object URL before the second PNG decode fails");
  assert.deepEqual(resourceAudit.revoked,resourceAudit.created,"all staged object URLs must be revoked after a later PNG decode failure");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","late PNG decode failure must preserve the existing 35-layer session");
  assert.equal(await page.locator('[aria-label="root 可见"]').isChecked(),false,"late PNG decode failure must preserve hidden root visibility");
  await page.getByRole("button",{name:"pelvis",exact:true}).click();
  assert.equal(await page.locator("#layer-opacity").inputValue(),"35","late PNG decode failure must preserve the existing pelvis opacity");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","late PNG decode failure must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","late PNG decode failure must preserve root pivot Y");
  // A corrupted central-directory CRC must be rejected without partially replacing the restored 35-layer session.
  const corruptedZip=Buffer.from(zip);
  corruptedZip.writeUInt32LE((corruptedZip.readUInt32LE(centralOffset+16)^0xffffffff)>>>0,centralOffset+16);
  await page.locator("#import-zip").setInputFiles({name:"corrupted.zip",mimeType:"application/zip",buffer:corruptedZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 本地与中央目录不一致"));
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","a rejected ZIP must not partially replace the current 35-layer session");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","a rejected ZIP must preserve the current root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","a rejected ZIP must preserve the current root pivot Y");
  // Stage 49: tampering with PNG payload bytes while leaving both ZIP CRC fields intact must fail CRC-32 preflight atomically.
  const tamperedPayloadZip=Buffer.from(zip);
  const rootLocalNameLength=tamperedPayloadZip.readUInt16LE(26);
  const rootLocalExtraLength=tamperedPayloadZip.readUInt16LE(28);
  const rootPayloadStart=30+rootLocalNameLength+rootLocalExtraLength;
  assert.equal(tamperedPayloadZip.subarray(30,30+rootLocalNameLength).toString("utf8"),"assets/portrait-layers/root.png","first ZIP entry fixture must be the root PNG");
  tamperedPayloadZip[rootPayloadStart+64]^=0x01;
  await page.locator("#import-zip").setInputFiles({name:"tampered-payload.zip",mimeType:"application/zip",buffer:tamperedPayloadZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：CRC-32 校验失败：assets/portrait-layers/root.png"));
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","payload CRC rejection must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","payload CRC rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","payload CRC rejection must preserve root pivot Y");
  // Stage 50: matching but false local/central CRC metadata must still fail against the actual PNG payload.
  const falseCrcZip=Buffer.from(zip);
  let rootCentralOffset=centralOffset,rootLocalOffset=-1;
  for(let i=0;i<entryCount;i++){
    const nameLength=falseCrcZip.readUInt16LE(rootCentralOffset+28);
    const extraLength=falseCrcZip.readUInt16LE(rootCentralOffset+30);
    const commentLength=falseCrcZip.readUInt16LE(rootCentralOffset+32);
    const name=falseCrcZip.subarray(rootCentralOffset+46,rootCentralOffset+46+nameLength).toString("utf8");
    if(name==="assets/portrait-layers/root.png"){
      rootLocalOffset=falseCrcZip.readUInt32LE(rootCentralOffset+42);
      break;
    }
    rootCentralOffset+=46+nameLength+extraLength+commentLength;
  }
  assert.ok(rootLocalOffset>=0,"root PNG local header must exist for the false-CRC fixture");
  const falseCrc=(falseCrcZip.readUInt32LE(rootCentralOffset+16)^0x00000001)>>>0;
  falseCrcZip.writeUInt32LE(falseCrc,rootCentralOffset+16);
  falseCrcZip.writeUInt32LE(falseCrc,rootLocalOffset+14);
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#import-zip").setInputFiles({name:"matching-false-crc.zip",mimeType:"application/zip",buffer:falseCrcZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：CRC-32 校验失败：assets/portrait-layers/root.png"));
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","matching false CRC metadata must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","matching false CRC rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","matching false CRC rejection must preserve root pivot Y");
  // Stage 51: a valid ZIP that fails during a later PNG decode must close staged bitmaps and preserve the previous session atomically.
  await page.evaluate(()=>{
    window.__stage51OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage51DecodeCount=0;window.__stage51ClosedBitmapCount=0;
    window.createImageBitmap=async function(source,...args){
      if(source instanceof Blob){
        window.__stage51DecodeCount++;
        if(window.__stage51DecodeCount===3)throw new Error("Stage51 injected PNG decode failure");
        const bitmap=await window.__stage51OriginalCreateImageBitmap.call(this,source,...args);
        const close=bitmap.close.bind(bitmap);
        bitmap.close=()=>{window.__stage51ClosedBitmapCount++;close();};
        return bitmap;
      }
      return window.__stage51OriginalCreateImageBitmap.call(this,source,...args);
    };
  });
  await page.locator("#import-zip").setInputFiles({name:"decode-failure.zip",mimeType:"application/zip",buffer:zip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：Stage51 injected PNG decode failure"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage51DecodeCount),3,"the injected decode failure must occur after two staged PNGs decode");
  assert.equal(await page.evaluate(()=>window.__stage51ClosedBitmapCount),2,"all successfully staged bitmaps must close when a later PNG decode fails");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","a late PNG decode failure must preserve all 35 previously imported layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","a late PNG decode failure must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","a late PNG decode failure must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage51OriginalCreateImageBitmap;});
  // Stage 52: duplicate ZIP paths must be rejected before decoding or replacing any live layer.
  const duplicateRootEntries=[...zipEntries.entries(),["assets/portrait-layers/root.png",zipEntries.get("assets/portrait-layers/root.png")]];
  const duplicateRootZip=buildStoredZip(duplicateRootEntries);
  await page.evaluate(()=>{window.__stage52DecodeCount=0;window.__stage52OriginalCreateImageBitmap=window.createImageBitmap;window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage52DecodeCount++;return window.__stage52OriginalCreateImageBitmap.call(this,source,...args);};});
  await page.locator("#import-zip").setInputFiles({name:"duplicate-root-entry.zip",mimeType:"application/zip",buffer:duplicateRootZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 存在重复文件名：assets/portrait-layers/root.png"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage52DecodeCount),0,"duplicate ZIP paths must be rejected before any PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","duplicate ZIP paths must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","duplicate ZIP paths must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","duplicate ZIP paths must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage52OriginalCreateImageBitmap;});

  // Stage 53: a local-header filename that disagrees with the central directory must be rejected before PNG decoding.
  const mismatchedLocalNameZip=Buffer.from(zip);
  const rootLocalNameOffset=rootLocalOffset+30;
  const mismatchedRootLocalNameLength=mismatchedLocalNameZip.readUInt16LE(rootLocalOffset+26);
  assert.equal(mismatchedLocalNameZip.subarray(rootLocalNameOffset,rootLocalNameOffset+mismatchedRootLocalNameLength).toString("utf8"),"assets/portrait-layers/root.png","fixture must locate the complete root local-header filename");
  mismatchedLocalNameZip[rootLocalNameOffset]="x".charCodeAt(0);
  await page.evaluate(()=>{
    window.__stage53DecodeCount=0;window.__stage53OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage53DecodeCount++;return window.__stage53OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.locator("#import-zip").setInputFiles({name:"mismatched-local-name.zip",mimeType:"application/zip",buffer:mismatchedLocalNameZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 本地与中央目录不一致：assets/portrait-layers/root.png"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage53DecodeCount),0,"local/central filename mismatch must be rejected before any PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","local/central filename mismatch must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","local/central filename mismatch must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","local/central filename mismatch must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage53OriginalCreateImageBitmap;});

  // Stage 54: unsupported compression methods must be rejected before decoding or replacing live layers.
  const unsupportedMethodZip=Buffer.from(zip);
  unsupportedMethodZip.writeUInt16LE(8,rootCentralOffset+10);
  unsupportedMethodZip.writeUInt16LE(8,rootLocalOffset+8);
  await page.evaluate(()=>{
    window.__stage54DecodeCount=0;window.__stage54OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage54DecodeCount++;return window.__stage54OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.locator("#import-zip").setInputFiles({name:"unsupported-compression-method.zip",mimeType:"application/zip",buffer:unsupportedMethodZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 条目格式不受支持：assets/portrait-layers/root.png"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage54DecodeCount),0,"unsupported ZIP compression methods must be rejected before any PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","unsupported compression method must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","unsupported compression method must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","unsupported compression method must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage54OriginalCreateImageBitmap;});

  // Stage 55: data-descriptor flag must be rejected before decoding or replacing live layers.
  const dataDescriptorFlagZip=Buffer.from(zip);
  dataDescriptorFlagZip.writeUInt16LE(8,rootCentralOffset+8);
  dataDescriptorFlagZip.writeUInt16LE(8,rootLocalOffset+6);
  await page.evaluate(()=>{
    window.__stage55DecodeCount=0;window.__stage55OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage55DecodeCount++;return window.__stage55OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#import-zip").setInputFiles({name:"data-descriptor-flag.zip",mimeType:"application/zip",buffer:dataDescriptorFlagZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 条目格式不受支持：assets/portrait-layers/root.png"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage55DecodeCount),0,"unsupported ZIP data-descriptor flags must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","unsupported data-descriptor flags must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","unsupported data-descriptor flags must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","unsupported data-descriptor flags must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage55OriginalCreateImageBitmap;});

  // Stage 56: reject unsupported ZIP general-purpose flags (e.g. strong encryption) before decoding.
  const unsupportedFlagZip=Buffer.from(zip);
  unsupportedFlagZip.writeUInt16LE(0x0040,rootCentralOffset+8);
  unsupportedFlagZip.writeUInt16LE(0x0040,rootLocalOffset+6);
  await page.evaluate(()=>{
    window.__stage56DecodeCount=0;window.__stage56OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage56DecodeCount++;return window.__stage56OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#import-zip").setInputFiles({name:"unsupported-general-purpose-flag.zip",mimeType:"application/zip",buffer:unsupportedFlagZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 条目格式不受支持：assets/portrait-layers/root.png"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage56DecodeCount),0,"unsupported ZIP general-purpose flags must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","unsupported ZIP flags must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","unsupported ZIP flags must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","unsupported ZIP flags must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage56OriginalCreateImageBitmap;});

  // Stage 58: a ZIP comment containing an EOCD signature must not shadow the real end record.
  const commentedZip=Buffer.concat([Buffer.from(zip),Buffer.alloc(30)]);
  commentedZip.writeUInt16LE(30,eocd+20);
  commentedZip.writeUInt32LE(0x06054b50,eocd+22);
  await page.locator("#import-zip").setInputFiles({name:"comment-with-eocd-signature.zip",mimeType:"application/zip",buffer:commentedZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 备份恢复完成：35 层 PNG 已解码"),{timeout:10000});
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","an EOCD signature inside the ZIP comment must not prevent a valid backup from restoring");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","a ZIP comment containing an EOCD signature must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","a ZIP comment containing an EOCD signature must preserve root pivot Y");

  // Stage 57: a valid local header whose declared data range consumes the next local header byte must be rejected as overlapping.
  const overlappingLocalRecordZip=Buffer.from(zip);
  let pelvisCentralOffset=centralOffset,pelvisLocalOffset=-1;
  for(let i=0;i<entryCount;i++){
    const nameLength=overlappingLocalRecordZip.readUInt16LE(pelvisCentralOffset+28),extraLength=overlappingLocalRecordZip.readUInt16LE(pelvisCentralOffset+30),commentLength=overlappingLocalRecordZip.readUInt16LE(pelvisCentralOffset+32);
    const name=overlappingLocalRecordZip.subarray(pelvisCentralOffset+46,pelvisCentralOffset+46+nameLength).toString("utf8");
    if(name==="assets/portrait-layers/pelvis.png"){pelvisLocalOffset=overlappingLocalRecordZip.readUInt32LE(pelvisCentralOffset+42);break;}
    pelvisCentralOffset+=46+nameLength+extraLength+commentLength;
  }
  assert.ok(pelvisLocalOffset>=0,"fixture must locate the next pelvis local record");
  const rootDataStart=rootLocalOffset+30+overlappingLocalRecordZip.readUInt16LE(rootLocalOffset+26)+overlappingLocalRecordZip.readUInt16LE(rootLocalOffset+28);
  const rootOriginalSize=overlappingLocalRecordZip.readUInt32LE(rootLocalOffset+18);
  assert.equal(rootDataStart+rootOriginalSize,pelvisLocalOffset,"root and pelvis local records should be adjacent in the exported ZIP");
  const enlargedRootData=overlappingLocalRecordZip.subarray(rootDataStart,rootDataStart+rootOriginalSize+1);
  const enlargedRootCrc=crc32(enlargedRootData),enlargedRootSize=rootOriginalSize+1;
  overlappingLocalRecordZip.writeUInt32LE(enlargedRootCrc,rootLocalOffset+14);
  overlappingLocalRecordZip.writeUInt32LE(enlargedRootSize,rootLocalOffset+18);
  overlappingLocalRecordZip.writeUInt32LE(enlargedRootSize,rootLocalOffset+22);
  overlappingLocalRecordZip.writeUInt32LE(enlargedRootCrc,rootCentralOffset+16);
  overlappingLocalRecordZip.writeUInt32LE(enlargedRootSize,rootCentralOffset+20);
  overlappingLocalRecordZip.writeUInt32LE(enlargedRootSize,rootCentralOffset+24);
  await page.evaluate(()=>{
    window.__stage57DecodeCount=0;window.__stage57OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage57DecodeCount++;return window.__stage57OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#import-zip").setInputFiles({name:"overlapping-local-records.zip",mimeType:"application/zip",buffer:overlappingLocalRecordZip});
  // Input clearing only proves the handler took the file; wait for this
  // import's own rejection notice as the terminal signal.
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 本地文件记录互相重叠"),{timeout:10000});
  await page.waitForFunction(()=>document.querySelector("#import-zip")?.value==="",{timeout:10000});
  const overlapNotice=await page.locator("#notice").innerText();
  console.log("Stage 57 overlap import notice:",JSON.stringify(overlapNotice));
  assert.equal(overlapNotice,"ZIP 导入失败：ZIP 本地文件记录互相重叠：assets/portrait-layers/pelvis.png","overlapping local record rejection should report the exact conflicting entry");
  assert.equal(await page.evaluate(()=>window.__stage57DecodeCount),0,"overlapping ZIP local records must be rejected before any PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","overlapping ZIP local records must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","overlapping ZIP local records must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","overlapping ZIP local records must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage57OriginalCreateImageBitmap;});

  // Stage 59: a nonzero EOCD disk number must reach the explicit multi-disk rejection before decoding.
  const multiDiskZip=Buffer.from(zip);
  multiDiskZip.writeUInt16LE(1,eocd+4);
  await page.evaluate(()=>{
    window.__stage59DecodeCount=0;window.__stage59OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage59DecodeCount++;return window.__stage59OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.locator("#import-zip").setInputFiles({name:"multi-disk.zip",mimeType:"application/zip",buffer:multiDiskZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：暂不支持多磁盘 ZIP"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage59DecodeCount),0,"multi-disk ZIP archives must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","multi-disk ZIP rejection must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","multi-disk ZIP rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","multi-disk ZIP rejection must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage59OriginalCreateImageBitmap;});

  // Stage 60: a central-directory entry assigned to another disk must be rejected before decoding.
  const splitEntryDiskZip=Buffer.from(zip);
  splitEntryDiskZip.writeUInt16LE(1,centralOffset+34);
  await page.evaluate(()=>{
    window.__stage60DecodeCount=0;window.__stage60OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage60DecodeCount++;return window.__stage60OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.locator("#import-zip").setInputFiles({name:"split-entry-disk.zip",mimeType:"application/zip",buffer:splitEntryDiskZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 条目格式不受支持：assets/portrait-layers/root.png"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage60DecodeCount),0,"a central-directory entry assigned to another disk must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","split-disk entry rejection must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","split-disk entry rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","split-disk entry rejection must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage60OriginalCreateImageBitmap;});

  // Stage 61: classic EOCD ZIP64 sentinel counts must be explicitly rejected before decoding.
  const zip64SentinelZip=Buffer.from(zip);
  zip64SentinelZip.writeUInt16LE(0xffff,eocd+8);
  zip64SentinelZip.writeUInt16LE(0xffff,eocd+10);
  await page.evaluate(()=>{
    window.__stage61DecodeCount=0;window.__stage61OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage61DecodeCount++;return window.__stage61OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.locator("#import-zip").setInputFiles({name:"zip64-sentinel.zip",mimeType:"application/zip",buffer:zip64SentinelZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：暂不支持 ZIP64 备份"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage61DecodeCount),0,"ZIP64 sentinel archives must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","ZIP64 sentinel rejection must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","ZIP64 sentinel rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","ZIP64 sentinel rejection must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage61OriginalCreateImageBitmap;});

  // Stage 62: a structurally placed ZIP64 EOCD record and locator must be detected before PNG decoding.
  const zip64Record=Buffer.alloc(56);
  zip64Record.writeUInt32LE(0x06064b50,0);
  zip64Record.writeBigUInt64LE(44n,4);
  zip64Record.writeUInt16LE(45,12);
  zip64Record.writeUInt16LE(45,14);
  zip64Record.writeUInt32LE(0,16);
  zip64Record.writeUInt32LE(0,20);
  zip64Record.writeBigUInt64LE(BigInt(zip.readUInt16LE(eocd+10)),24);
  zip64Record.writeBigUInt64LE(BigInt(zip.readUInt16LE(eocd+10)),32);
  zip64Record.writeBigUInt64LE(BigInt(zip.readUInt32LE(eocd+12)),40);
  zip64Record.writeBigUInt64LE(BigInt(zip.readUInt32LE(eocd+16)),48);
  const zip64Locator=Buffer.alloc(20);
  zip64Locator.writeUInt32LE(0x07064b50,0);
  zip64Locator.writeUInt32LE(0,4);
  zip64Locator.writeBigUInt64LE(BigInt(eocd),8);
  zip64Locator.writeUInt32LE(1,16);
  const zip64LocatorArchive=Buffer.concat([zip.subarray(0,eocd),zip64Record,zip64Locator,zip.subarray(eocd)]);
  await page.evaluate(()=>{
    window.__stage62DecodeCount=0;window.__stage62OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage62DecodeCount++;return window.__stage62OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#import-zip").setInputFiles({name:"zip64-locator.zip",mimeType:"application/zip",buffer:zip64LocatorArchive});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：暂不支持 ZIP64 备份"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage62DecodeCount),0,"ZIP64 locator archives must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","ZIP64 locator rejection must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","ZIP64 locator rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","ZIP64 locator rejection must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage62OriginalCreateImageBitmap;});

  // Stage 63: ZIP64 central-directory extra fields are rejected before image decoding.
  const zip64ExtraBase=Buffer.from(zip);
  const zip64ExtraEocd=zip64ExtraBase.readUInt32LE(zip64ExtraBase.length-22+16);
  const zip64ExtraEntry=zip64ExtraBase.readUInt32LE(zip64ExtraBase.length-22+16);
  const zip64ExtraNameLength=zip64ExtraBase.readUInt16LE(zip64ExtraEntry+28);
  const zip64ExtraInsert=zip64ExtraEntry+46+zip64ExtraNameLength;
  const zip64ExtraPayload=Buffer.alloc(20);
  zip64ExtraPayload.writeUInt16LE(0x0001,0);
  zip64ExtraPayload.writeUInt16LE(16,2);
  zip64ExtraPayload.writeBigUInt64LE(BigInt(zip64ExtraBase.readUInt32LE(zip64ExtraEntry+24)),4);
  zip64ExtraPayload.writeBigUInt64LE(BigInt(zip64ExtraBase.readUInt32LE(zip64ExtraEntry+20)),12);
  const zip64ExtraArchive=Buffer.concat([zip64ExtraBase.subarray(0,zip64ExtraInsert),zip64ExtraPayload,zip64ExtraBase.subarray(zip64ExtraInsert)]);
  zip64ExtraArchive.writeUInt16LE(20,zip64ExtraEntry+30);
  zip64ExtraArchive.writeUInt32LE(0xffffffff,zip64ExtraEntry+20);
  zip64ExtraArchive.writeUInt32LE(0xffffffff,zip64ExtraEntry+24);
  const zip64ExtraNewEocd=zip64ExtraBase.length-22+20;
  zip64ExtraArchive.writeUInt32LE(zip64ExtraBase.readUInt32LE(zip64ExtraBase.length-22+12)+20,zip64ExtraNewEocd+12);
  await page.evaluate(()=>{
    window.__stage63DecodeCount=0;window.__stage63OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage63DecodeCount++;return window.__stage63OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#import-zip").setInputFiles({name:"zip64-extra-field.zip",mimeType:"application/zip",buffer:zip64ExtraArchive});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：暂不支持 ZIP64 备份"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage63DecodeCount),0,"ZIP64 central extra fields must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","ZIP64 extra-field rejection must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","ZIP64 extra-field rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","ZIP64 extra-field rejection must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage63OriginalCreateImageBitmap;});

  // Stage 64: ZIP64 local-file-header extra fields are rejected before PNG decoding.
  const localZip64Base=Buffer.from(zip);
  let localZip64Central=centralOffset,localZip64Target=null;
  for(let i=0;i<entryCount;i++){
    const nameLength=localZip64Base.readUInt16LE(localZip64Central+28);
    const extraLength=localZip64Base.readUInt16LE(localZip64Central+30);
    const commentLength=localZip64Base.readUInt16LE(localZip64Central+32);
    const name=localZip64Base.subarray(localZip64Central+46,localZip64Central+46+nameLength).toString("utf8");
    if(name==="portrait-layers.draft.json"){
      localZip64Target={central:localZip64Central,local:localZip64Base.readUInt32LE(localZip64Central+42),nameLength};
      break;
    }
    localZip64Central+=46+nameLength+extraLength+commentLength;
  }
  assert.ok(localZip64Target,"manifest entry must exist for the local ZIP64 extra-field fixture");
  const localZip64Insert=localZip64Target.local+30+localZip64Target.nameLength;
  const localZip64Extra=Buffer.alloc(20);
  localZip64Extra.writeUInt16LE(0x0001,0);
  localZip64Extra.writeUInt16LE(16,2);
  localZip64Extra.writeBigUInt64LE(BigInt(localZip64Base.readUInt32LE(localZip64Target.local+22)),4);
  localZip64Extra.writeBigUInt64LE(BigInt(localZip64Base.readUInt32LE(localZip64Target.local+18)),12);
  const localZip64Archive=Buffer.concat([localZip64Base.subarray(0,localZip64Insert),localZip64Extra,localZip64Base.subarray(localZip64Insert)]);
  localZip64Archive.writeUInt16LE(20,localZip64Target.local+28);
  const localZip64NewCentralOffset=centralOffset+20;
  let localZip64Cursor=localZip64NewCentralOffset;
  for(let i=0;i<entryCount;i++){
    const nameLength=localZip64Archive.readUInt16LE(localZip64Cursor+28);
    const extraLength=localZip64Archive.readUInt16LE(localZip64Cursor+30);
    const commentLength=localZip64Archive.readUInt16LE(localZip64Cursor+32);
    const oldLocalOffset=localZip64Archive.readUInt32LE(localZip64Cursor+42);
    if(oldLocalOffset>localZip64Target.local)localZip64Archive.writeUInt32LE(oldLocalOffset+20,localZip64Cursor+42);
    localZip64Cursor+=46+nameLength+extraLength+commentLength;
  }
  const localZip64NewEocd=eocd+20;
  localZip64Archive.writeUInt32LE(localZip64NewCentralOffset,localZip64NewEocd+16);
  await page.evaluate(()=>{
    window.__stage64DecodeCount=0;window.__stage64OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage64DecodeCount++;return window.__stage64OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#import-zip").setInputFiles({name:"zip64-local-extra-field.zip",mimeType:"application/zip",buffer:localZip64Archive});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：暂不支持 ZIP64 备份"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage64DecodeCount),0,"ZIP64 local extra fields must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","ZIP64 local-extra rejection must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","ZIP64 local-extra rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","ZIP64 local-extra rejection must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage64OriginalCreateImageBitmap;});

  // Stage 65: malformed central-directory extra-field lengths are rejected before PNG decoding.
  const malformedCentralExtraBase=Buffer.from(zip);
  let malformedCentralExtraCursor=centralOffset,malformedCentralExtraTarget=null;
  for(let i=0;i<entryCount;i++){
    const nameLength=malformedCentralExtraBase.readUInt16LE(malformedCentralExtraCursor+28);
    const extraLength=malformedCentralExtraBase.readUInt16LE(malformedCentralExtraCursor+30);
    const commentLength=malformedCentralExtraBase.readUInt16LE(malformedCentralExtraCursor+32);
    const name=malformedCentralExtraBase.subarray(malformedCentralExtraCursor+46,malformedCentralExtraCursor+46+nameLength).toString("utf8");
    if(name==="portrait-layers.draft.json"){
      malformedCentralExtraTarget={central:malformedCentralExtraCursor,nameLength,extraLength};
      break;
    }
    malformedCentralExtraCursor+=46+nameLength+extraLength+commentLength;
  }
  assert.ok(malformedCentralExtraTarget,"manifest central-directory entry must exist for malformed extra-field fixture");
  assert.equal(malformedCentralExtraTarget.extraLength,0,"base manifest central-directory entry should have no extra fields");
  const malformedCentralExtraInsert=malformedCentralExtraTarget.central+46+malformedCentralExtraTarget.nameLength;
  const malformedCentralExtraField=Buffer.alloc(4);
  malformedCentralExtraField.writeUInt16LE(0xcafe,0);
  malformedCentralExtraField.writeUInt16LE(16,2);
  const malformedCentralExtraArchive=Buffer.concat([
    malformedCentralExtraBase.subarray(0,malformedCentralExtraInsert),
    malformedCentralExtraField,
    malformedCentralExtraBase.subarray(malformedCentralExtraInsert)
  ]);
  malformedCentralExtraArchive.writeUInt16LE(4,malformedCentralExtraTarget.central+30);
  const malformedCentralExtraEocd=eocd+4;
  malformedCentralExtraArchive.writeUInt32LE(centralSize+4,malformedCentralExtraEocd+12);
  await page.evaluate(()=>{
    window.__stage65DecodeCount=0;window.__stage65OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage65DecodeCount++;return window.__stage65OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.locator("#import-zip").setInputFiles({name:"malformed-central-extra-length.zip",mimeType:"application/zip",buffer:malformedCentralExtraArchive});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 扩展字段长度无效"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage65DecodeCount),0,"malformed central extra-field lengths must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","malformed central extra-field rejection must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","malformed central extra-field rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","malformed central extra-field rejection must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage65OriginalCreateImageBitmap;});

  // Stage 66: malformed local-file-header extra-field lengths are rejected before PNG decoding.
  const malformedLocalExtraBase=Buffer.from(zip);
  let malformedLocalExtraCentral=centralOffset,malformedLocalExtraTarget=null;
  for(let i=0;i<entryCount;i++){
    const nameLength=malformedLocalExtraBase.readUInt16LE(malformedLocalExtraCentral+28);
    const extraLength=malformedLocalExtraBase.readUInt16LE(malformedLocalExtraCentral+30);
    const commentLength=malformedLocalExtraBase.readUInt16LE(malformedLocalExtraCentral+32);
    const name=malformedLocalExtraBase.subarray(malformedLocalExtraCentral+46,malformedLocalExtraCentral+46+nameLength).toString("utf8");
    if(name==="portrait-layers.draft.json"){
      malformedLocalExtraTarget={
        central:malformedLocalExtraCentral,
        local:malformedLocalExtraBase.readUInt32LE(malformedLocalExtraCentral+42),
        nameLength,
        extraLength
      };
      break;
    }
    malformedLocalExtraCentral+=46+nameLength+extraLength+commentLength;
  }
  assert.ok(malformedLocalExtraTarget,"manifest entry must exist for malformed local extra-field fixture");
  assert.equal(malformedLocalExtraBase.readUInt16LE(malformedLocalExtraTarget.local+28),0,"base manifest local header should have no extra fields");
  const malformedLocalExtraInsert=malformedLocalExtraTarget.local+30+malformedLocalExtraTarget.nameLength;
  const malformedLocalExtraField=Buffer.alloc(4);
  malformedLocalExtraField.writeUInt16LE(0xcafe,0);
  malformedLocalExtraField.writeUInt16LE(16,2);
  const malformedLocalExtraArchive=Buffer.concat([
    malformedLocalExtraBase.subarray(0,malformedLocalExtraInsert),
    malformedLocalExtraField,
    malformedLocalExtraBase.subarray(malformedLocalExtraInsert)
  ]);
  malformedLocalExtraArchive.writeUInt16LE(4,malformedLocalExtraTarget.local+28);
  const malformedLocalExtraNewCentralOffset=centralOffset+4;
  let malformedLocalExtraCursor=malformedLocalExtraNewCentralOffset;
  for(let i=0;i<entryCount;i++){
    const nameLength=malformedLocalExtraArchive.readUInt16LE(malformedLocalExtraCursor+28);
    const extraLength=malformedLocalExtraArchive.readUInt16LE(malformedLocalExtraCursor+30);
    const commentLength=malformedLocalExtraArchive.readUInt16LE(malformedLocalExtraCursor+32);
    const oldLocalOffset=malformedLocalExtraArchive.readUInt32LE(malformedLocalExtraCursor+42);
    if(oldLocalOffset>malformedLocalExtraTarget.local)malformedLocalExtraArchive.writeUInt32LE(oldLocalOffset+4,malformedLocalExtraCursor+42);
    malformedLocalExtraCursor+=46+nameLength+extraLength+commentLength;
  }
  const malformedLocalExtraEocd=eocd+4;
  malformedLocalExtraArchive.writeUInt32LE(malformedLocalExtraNewCentralOffset,malformedLocalExtraEocd+16);
  await page.evaluate(()=>{
    window.__stage66DecodeCount=0;window.__stage66OriginalCreateImageBitmap=window.createImageBitmap;
    window.createImageBitmap=async function(source,...args){if(source instanceof Blob)window.__stage66DecodeCount++;return window.__stage66OriginalCreateImageBitmap.call(this,source,...args);};
  });
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.locator("#import-zip").setInputFiles({name:"malformed-local-extra-length.zip",mimeType:"application/zip",buffer:malformedLocalExtraArchive});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 扩展字段长度无效"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage66DecodeCount),0,"malformed local extra-field lengths must be rejected before PNG decoding");
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","malformed local extra-field rejection must preserve all 35 existing layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","malformed local extra-field rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","malformed local extra-field rejection must preserve root pivot Y");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage66OriginalCreateImageBitmap;});

  // EOCD per-disk entry count must agree with the total entry count; rejection is atomic.
  const mismatchedCountZip=Buffer.from(zip);
  mismatchedCountZip.writeUInt16LE(35,eocd+8);
  await page.locator("#import-zip").setInputFiles({name:"mismatched-count.zip",mimeType:"application/zip",buffer:mismatchedCountZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：ZIP 磁盘条目数与总条目数不匹配"));
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","entry-count rejection must preserve all 35 layers");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","entry-count rejection must preserve root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","entry-count rejection must preserve root pivot Y");
  // Mutate the manifest pivot while preserving valid ZIP structure and CRCs; semantic preflight must reject it atomically.
  const invalidPivotZip=Buffer.from(zip);
  const manifestEntry=centralNames.has("portrait-layers.draft.json")?(()=>{let p=centralOffset;for(let i=0;i<entryCount;i++){const nl=invalidPivotZip.readUInt16LE(p+28),ex=invalidPivotZip.readUInt16LE(p+30),co=invalidPivotZip.readUInt16LE(p+32),nm=invalidPivotZip.subarray(p+46,p+46+nl).toString("utf8");if(nm==="portrait-layers.draft.json")return {central:p,local:invalidPivotZip.readUInt32LE(p+42),nameLength:nl,extra:ex};p+=46+nl+ex+co;}return null;})():null;
  assert.ok(manifestEntry,"manifest central-directory entry must exist");
  const manifestStart=manifestEntry.local+30+invalidPivotZip.readUInt16LE(manifestEntry.local+26)+invalidPivotZip.readUInt16LE(manifestEntry.local+28);
  const manifestLength=invalidPivotZip.readUInt32LE(manifestEntry.local+18);
  const manifestText=invalidPivotZip.subarray(manifestStart,manifestStart+manifestLength).toString("utf8");
  const invalidManifestText=manifestText.replace('"pivotX": 123','"pivotX": -12');
  assert.notEqual(invalidManifestText,manifestText,"fixture must locate the non-default root pivot field");
  const invalidManifestBytes=Buffer.from(invalidManifestText,"utf8");
  assert.equal(invalidManifestBytes.length,manifestLength,"pivot mutation must preserve manifest byte length");
  invalidManifestBytes.copy(invalidPivotZip,manifestStart);
  const manifestCrc=crc32(invalidManifestBytes);
  invalidPivotZip.writeUInt32LE(manifestCrc,manifestEntry.local+14);
  invalidPivotZip.writeUInt32LE(manifestCrc,manifestEntry.central+16);
  await page.locator("#import-zip").setInputFiles({name:"invalid-pivot.zip",mimeType:"application/zip",buffer:invalidPivotZip});
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 导入失败：Pivot 数据超出画布或格式无效：root"));
  assert.equal(await page.locator("#canvas-count").innerText(),"35 / 35 层","invalid manifest pivot must not replace the current session");
  await page.getByRole("button",{name:"root",exact:true}).click();
  assert.equal(await page.locator("#pivot-x").inputValue(),"123","invalid manifest pivot must preserve current root pivot X");
  assert.equal(await page.locator("#pivot-y").inputValue(),"456","invalid manifest pivot must preserve current root pivot Y");
  // Stage 42: composite PNG must freeze visible state, opacity and source Blob at click time.
  await page.getByRole("button",{name:"root",exact:true}).click();
  await page.locator('[aria-label="root 可见"]').check();
  await page.evaluate(()=>{
    const opacity=document.querySelector("#layer-opacity");
    opacity.value="100";opacity.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await page.evaluate(()=>{
    window.__stage42OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage42FirstDecodeStarted=false;window.__stage42ReleaseDecode=null;
    window.__stage42DecodeGate=new Promise(resolve=>{window.__stage42ReleaseDecode=resolve;});
    window.createImageBitmap=async function(source,...args){
      if(!window.__stage42FirstDecodeStarted&&source instanceof Blob){
        window.__stage42FirstDecodeStarted=true;
        await window.__stage42DecodeGate;
      }
      return window.__stage42OriginalCreateImageBitmap.call(this,source,...args);
    };
  });
  const compositePromise=page.waitForEvent("download");
  await page.locator("#export-composite").click();
  await page.waitForFunction(()=>window.__stage42FirstDecodeStarted===true,{timeout:10000});
  // Hide the source layer and lower opacity after the click-time snapshot.
  await page.locator('[aria-label="root 可见"]').uncheck();
  await page.evaluate(()=>{
    const opacity=document.querySelector("#layer-opacity");
    opacity.value="0";opacity.dispatchEvent(new Event("input",{bubbles:true}));
    window.__stage42ReleaseDecode();
  });
  const composite=await compositePromise,compositePath=await composite.path();
  await page.evaluate(()=>{window.createImageBitmap=window.__stage42OriginalCreateImageBitmap;});
  const compositeBytes=await readFile(compositePath);
  assert.equal(compositeBytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a","composite export should be a PNG");
  assert.equal(compositeBytes.readUInt32BE(16),1254,"composite export must retain full canvas width");
  assert.equal(compositeBytes.readUInt32BE(20),1254,"composite export must retain full canvas height");
  const sampledComposite=await page.evaluate(async base64=>{
    const image=new Image();image.src="data:image/png;base64,"+base64;await image.decode();
    const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;
    const context=canvas.getContext("2d",{willReadFrequently:true});context.drawImage(image,-100,-100);
    return Array.from(context.getImageData(0,0,1,1).data);
  },compositeBytes.toString("base64"));
  assert.ok(sampledComposite[0]>sampledComposite[2],"composite export must retain the click-time red root layer after it is hidden: "+sampledComposite.join(","));
  assert.ok(sampledComposite[3]>=250,"composite export must retain click-time 100% opacity, not the later hidden/0% state: "+sampledComposite.join(","));
  await page.locator('[aria-label="root 可见"]').check();
  await page.evaluate(()=>{
    const opacity=document.querySelector("#layer-opacity");
    opacity.value="100";opacity.dispatchEvent(new Event("input",{bubbles:true}));
  });
  // Stage 43: a failed later decode must abort the export and close earlier temporary bitmaps.
  await page.evaluate(()=>{
    window.__stage43OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage43DecodeCount=0;window.__stage43ClosedBitmapCount=0;
    window.createImageBitmap=async function(source,...args){
      window.__stage43DecodeCount++;
      if(window.__stage43DecodeCount===2)throw new Error("Stage43 injected decode failure");
      const bitmap=await window.__stage43OriginalCreateImageBitmap.call(this,source,...args);
      const close=bitmap.close.bind(bitmap);
      bitmap.close=()=>{window.__stage43ClosedBitmapCount++;close();};
      return bitmap;
    };
  });
  const unexpectedCompositeDownload=page.waitForEvent("download",{timeout:1500}).then(()=>true).catch(()=>false);
  await page.locator("#export-composite").click();
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("合成 PNG 导出失败：Stage43 injected decode failure"),{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__stage43DecodeCount),2,"the injected failure should occur on the second visible layer decode");
  assert.equal(await page.evaluate(()=>window.__stage43ClosedBitmapCount),1,"the successfully decoded first temporary bitmap must be closed after a later decode fails");
  assert.equal(await unexpectedCompositeDownload,false,"a failed composite decode must not download a partial PNG");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage43OriginalCreateImageBitmap;});
  // Stage 44: composite export must retain the click-time z-order while decoding is paused.
  for(let i=0;i<35;i++){
    const checkbox=page.locator("#layer-list input").nth(i);
    const bone=(await checkbox.getAttribute("aria-label")).replace(" 可见","");
    if(bone==="root"||bone==="pelvis")await checkbox.check();else await checkbox.uncheck();
  }
  await page.getByRole("button",{name:"root",exact:true}).click();
  await page.evaluate(()=>{const opacity=document.querySelector("#layer-opacity");opacity.value="100";opacity.dispatchEvent(new Event("input",{bubbles:true}));});
  await page.getByRole("button",{name:"pelvis",exact:true}).click();
  await page.evaluate(()=>{const opacity=document.querySelector("#layer-opacity");opacity.value="100";opacity.dispatchEvent(new Event("input",{bubbles:true}));});
  while(await page.locator("#move-down").isEnabled())await page.locator("#move-down").click();
  await page.evaluate(()=>{
    window.__stage44OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage44FirstDecodeStarted=false;window.__stage44ReleaseDecode=null;
    window.__stage44DecodeGate=new Promise(resolve=>{window.__stage44ReleaseDecode=resolve;});
    window.createImageBitmap=async function(source,...args){
      if(!window.__stage44FirstDecodeStarted&&source instanceof Blob){
        window.__stage44FirstDecodeStarted=true;
        await window.__stage44DecodeGate;
      }
      return window.__stage44OriginalCreateImageBitmap.call(this,source,...args);
    };
  });
  const orderCompositePromise=page.waitForEvent("download");
  await page.locator("#export-composite").click();
  await page.waitForFunction(()=>window.__stage44FirstDecodeStarted===true,{timeout:10000});
  while(await page.locator("#move-up").isEnabled())await page.locator("#move-up").click();
  await page.evaluate(()=>window.__stage44ReleaseDecode());
  const orderComposite=await orderCompositePromise,orderCompositeBytes=await readFile(await orderComposite.path());
  await page.evaluate(()=>{window.createImageBitmap=window.__stage44OriginalCreateImageBitmap;});
  const orderSample=await page.evaluate(async base64=>{
    const image=new Image();image.src="data:image/png;base64,"+base64;await image.decode();
    const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;
    const context=canvas.getContext("2d",{willReadFrequently:true});context.drawImage(image,-100,-100);
    return Array.from(context.getImageData(0,0,1,1).data);
  },orderCompositeBytes.toString("base64"));
  assert.ok(orderSample[2]>orderSample[0],"composite export must keep pelvis above root in the click-time order even after the live order is reversed: "+orderSample.join(","));
  for(let i=0;i<35;i++){
    const checkbox=page.locator("#layer-list input").nth(i);
    const bone=(await checkbox.getAttribute("aria-label")).replace(" 可见","");
    if(bone!=="root"&&bone!=="pelvis")await checkbox.check();
  }
  const manifestPromise=page.waitForEvent("download");
  await page.locator("#export-manifest").click();
  const manifestDownload=await manifestPromise,manifestPath=await manifestDownload.path();
  const manifest=JSON.parse(await readFile(manifestPath,"utf8"));
  assert.equal(manifest.layers.length,35);
  assert.equal(manifest.status,"all-images-present-pivots-unverified");
  for(const bone of rigBones){
    await page.getByRole("button",{name:bone,exact:true}).click();
    await page.locator("#pivot-reviewed").check();
  }
  const reviewedManifestPromise=page.waitForEvent("download");
  await page.locator("#export-manifest").click();
  const reviewedManifestDownload=await reviewedManifestPromise;
  const reviewedManifest=JSON.parse(await readFile(await reviewedManifestDownload.path(),"utf8"));
  assert.equal(reviewedManifest.status,"all-images-present-pivots-reviewed","manifest may claim reviewed only after every one of the 35 bones is manually reviewed");
  assert.ok(reviewedManifest.layers.every(layer=>layer.pivotReviewed===true),"reviewed manifest must persist true for every bone");
  const reviewedZipPromise=page.waitForEvent("download");
  await page.locator("#export-zip").click();
  const reviewedZipDownload=await reviewedZipPromise;
  const reviewedZipBytes=await readFile(await reviewedZipDownload.path());
  const reviewedManifestEntryOffset=reviewedZipBytes.indexOf(Buffer.from("portrait-layers.draft.json"));
  assert.ok(reviewedManifestEntryOffset>0,"reviewed ZIP must contain its draft manifest entry");
  const reviewedNameLength=reviewedZipBytes.readUInt16LE(reviewedManifestEntryOffset-4);
  const reviewedDataStart=reviewedManifestEntryOffset+reviewedNameLength;
  const reviewedDataLength=reviewedZipBytes.readUInt32LE(reviewedManifestEntryOffset-12);
  const reviewedZipManifest=JSON.parse(reviewedZipBytes.subarray(reviewedDataStart,reviewedDataStart+reviewedDataLength).toString("utf8"));
  assert.equal(reviewedZipManifest.status,"all-images-present-pivots-reviewed","ZIP must use the reviewed status only when all 35 flags are true");
  assert.ok(reviewedZipManifest.layers.every(layer=>layer.pivotReviewed===true),"reviewed ZIP must persist all 35 manual review flags");
  await page.getByRole("button",{name:"root",exact:true}).click();
  await page.locator("#pivot-y").fill("457");await page.locator("#pivot-y").dispatchEvent("change");
  assert.equal(await page.locator("#pivot-reviewed").isChecked(),false,"a pivot edit must revoke a previously complete review");
  const revokedManifestPromise=page.waitForEvent("download");
  await page.locator("#export-manifest").click();
  const revokedManifestDownload=await revokedManifestPromise;
  const revokedManifest=JSON.parse(await readFile(await revokedManifestDownload.path(),"utf8"));
  assert.equal(revokedManifest.status,"all-images-present-pivots-unverified","editing one pivot must revoke the all-reviewed manifest status");
  await page.getByRole("button",{name:"companion",exact:true}).click();
  const selectedLayerPromise=page.waitForEvent("download");
  await page.locator("#export-selected-layer").click();
  const selectedLayerDownload=await selectedLayerPromise;
  assert.equal(selectedLayerDownload.suggestedFilename(),"companion.png","single-layer export should use the selected bone name");
  const selectedLayerPath=await selectedLayerDownload.path();
  const selectedLayerBytes=await readFile(selectedLayerPath);
  assert.equal(selectedLayerBytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a","single-layer export should remain a PNG");
  assert.equal(selectedLayerBytes.readUInt32BE(16),1254,"single-layer export must retain full canvas width");
  assert.equal(selectedLayerBytes.readUInt32BE(20),1254,"single-layer export must retain full canvas height");
  assert.ok(selectedLayerBytes.length>100,"single-layer export should contain image data");
  assert.deepEqual(selectedLayerBytes,red,"single-layer export must preserve every byte of the imported PNG without recompression or preview-side effects");
  // Stage 45: stale QA decode must close its bitmap and not overwrite results after removal.
  await page.getByRole("button",{name:"head",exact:true}).click();
  // Finish the selection-triggered mask load before intercepting createImageBitmap;
  // otherwise the test may gate the mask preview decode instead of the QA decode.
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 head 的遮罩草稿"),{timeout:10000});
  await page.evaluate(()=>{document.querySelector("#layer-qa-result").textContent="stage45-sentinel";});
  const qaBeforeStage45="stage45-sentinel";
  await page.evaluate(()=>{
    window.__stage45OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage45DecodeStarted=false;window.__stage45ReleaseDecode=null;window.__stage45ClosedBitmapCount=0;
    window.__stage45DecodeGate=new Promise(resolve=>{window.__stage45ReleaseDecode=resolve;});
    window.createImageBitmap=async function(source,...args){
      const bitmap=await window.__stage45OriginalCreateImageBitmap.call(this,source,...args);
      if(!window.__stage45DecodeStarted&&source instanceof Blob){
        window.__stage45DecodeStarted=true;
        const close=bitmap.close.bind(bitmap);
        bitmap.close=()=>{window.__stage45ClosedBitmapCount++;close();};
        await window.__stage45DecodeGate;
      }
      return bitmap;
    };
  });
  await page.locator("#inspect-selected-layer").click();
  await page.waitForFunction(()=>window.__stage45DecodeStarted===true,{timeout:10000});
  await page.locator("#remove-layer").click();
  await page.waitForFunction(()=>document.querySelector('[aria-label="head 可见"]')?.disabled===true);
  await page.evaluate(()=>window.__stage45ReleaseDecode());
  await page.waitForFunction(()=>window.__stage45ClosedBitmapCount===1,{timeout:10000});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
  assert.equal(await page.locator("#layer-qa-result").innerText(),qaBeforeStage45,"a removed layer's delayed QA result must not overwrite the previous result");
  assert.equal(await page.evaluate(()=>window.__stage45ClosedBitmapCount),1,"the bitmap decoded for a now-removed layer must still be closed");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage45OriginalCreateImageBitmap;});
  // Stage 46: changing selection during QA decode must not publish a result for the previous bone.
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.getByRole("button",{name:"chest",exact:true}).click();
  // Finish the selection-triggered mask load before gating decodes (as Stage 45
  // does for head), otherwise the gate may capture the mask preview decode.
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 chest 的遮罩草稿"),{timeout:10000});
  await page.evaluate(()=>{document.querySelector("#layer-qa-result").textContent="stage46-sentinel";});
  const qaBeforeStage46="stage46-sentinel";
  await page.evaluate(()=>{
    window.__stage46OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage46DecodeStarted=false;window.__stage46ReleaseDecode=null;window.__stage46ClosedBitmapCount=0;
    window.__stage46DecodeGate=new Promise(resolve=>{window.__stage46ReleaseDecode=resolve;});
    window.createImageBitmap=async function(source,...args){
      const bitmap=await window.__stage46OriginalCreateImageBitmap.call(this,source,...args);
      if(!window.__stage46DecodeStarted&&source instanceof Blob){
        window.__stage46DecodeStarted=true;
        const close=bitmap.close.bind(bitmap);
        bitmap.close=()=>{window.__stage46ClosedBitmapCount++;close();};
        await window.__stage46DecodeGate;
      }
      return bitmap;
    };
  });
  await page.locator("#inspect-selected-layer").click();
  await page.waitForFunction(()=>window.__stage46DecodeStarted===true,{timeout:10000});
  await page.getByRole("button",{name:"companion",exact:true}).click();
  assert.equal(await page.locator("#selected-name").innerText(),"companion","the Stage 46 selection change must be applied before releasing the delayed chest decode");
  await page.evaluate(()=>window.__stage46ReleaseDecode());
  await page.waitForFunction(()=>window.__stage46ClosedBitmapCount===1,{timeout:10000});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
  assert.equal(await page.locator("#layer-qa-result").innerText(),qaBeforeStage46,"a QA result for the previously selected bone must be discarded after selection changes");
  assert.equal(await page.evaluate(()=>window.__stage46ClosedBitmapCount),1,"the bitmap decoded for a no-longer-selected bone must still be closed");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage46OriginalCreateImageBitmap;});
  // Stage 47: a master-reference decode finishing after page teardown must close, not leak.
  const closingPage=await context.newPage();
  closingPage.on("pageerror",e=>errors.push(e.message));
  await closingPage.goto("http://127.0.0.1:4173/portrait-editor.html",{waitUntil:"networkidle"});
  await closingPage.evaluate(()=>{
    window.__stage47OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage47DecodeStarted=false;window.__stage47ReleaseDecode=null;window.__stage47ClosedBitmapCount=0;
    window.__stage47DecodeGate=new Promise(resolve=>{window.__stage47ReleaseDecode=resolve;});
    window.createImageBitmap=async function(source,...args){
      const bitmap=await window.__stage47OriginalCreateImageBitmap.call(this,source,...args);
      if(!window.__stage47DecodeStarted&&source instanceof Blob){
        window.__stage47DecodeStarted=true;
        const close=bitmap.close.bind(bitmap);
        bitmap.close=()=>{window.__stage47ClosedBitmapCount++;close();};
        await window.__stage47DecodeGate;
      }
      return bitmap;
    };
  });
  await closingPage.getByRole("button",{name:"root",exact:true}).click();
  await closingPage.locator("#load-mask-source").click();
  await closingPage.waitForFunction(()=>window.__stage47DecodeStarted===true,{timeout:10000});
  await closingPage.evaluate(()=>window.dispatchEvent(new Event("beforeunload")));
  await closingPage.evaluate(()=>window.__stage47ReleaseDecode());
  await closingPage.waitForFunction(()=>window.__stage47ClosedBitmapCount===1,{timeout:10000});
  await closingPage.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("无法载入遮罩底图：编辑器已关闭"),{timeout:10000});
  await closingPage.close();
  // Stage 48: batch pixel QA publishes a complete report, but cancels atomically if any scanned layer changes.
  const expectedBatchCount=Number((await page.locator("#canvas-count").innerText()).split(" /")[0]);
  await page.locator("#inspect-all-layers").click();
  await page.waitForFunction(()=>{const message=document.querySelector("#notice")?.textContent||"";return message.includes("批量像素检查完成")||message.includes("批量像素检查失败")||message.includes("批量检查已取消");},{timeout:60000});
  assert.match(await page.locator("#notice").innerText(),/批量像素检查完成/,"batch QA should finish without errors");
  const completeBatchReport=await page.locator("#batch-qa-result").innerText();
  assert.ok(completeBatchReport.includes(`已检查 ${expectedBatchCount} 层`),"batch QA should report every imported layer");
  assert.ok(completeBatchReport.includes("root：整画布不透明"),"batch QA should classify opaque layers");
  assert.ok(completeBatchReport.includes("chest：含半透明像素"),"batch QA should detect partial-alpha antialiasing pixels");
  await page.evaluate(()=>{
    window.__stage48OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage48DecodeStarted=false;window.__stage48ReleaseDecode=null;window.__stage48ClosedBitmapCount=0;
    window.__stage48DecodeGate=new Promise(resolve=>{window.__stage48ReleaseDecode=resolve;});
    window.createImageBitmap=async function(source,...args){
      const bitmap=await window.__stage48OriginalCreateImageBitmap.call(this,source,...args);
      if(!window.__stage48DecodeStarted&&source instanceof Blob){
        window.__stage48DecodeStarted=true;
        const close=bitmap.close.bind(bitmap);
        bitmap.close=()=>{window.__stage48ClosedBitmapCount++;close();};
        await window.__stage48DecodeGate;
      }
      return bitmap;
    };
  });
  await page.locator("#inspect-all-layers").click();
  await page.waitForFunction(()=>window.__stage48DecodeStarted===true,{timeout:10000});
  await page.getByRole("button",{name:"pelvis",exact:true}).click();
  await page.locator("#remove-layer").click();
  await page.evaluate(()=>window.__stage48ReleaseDecode());
  await page.waitForFunction(()=>document.querySelector("#inspect-all-layers")?.disabled===false,{timeout:10000});
  assert.equal(await page.locator("#batch-qa-result").innerText(),completeBatchReport,"a stale batch scan must not publish a partial report");
  assert.equal(await page.evaluate(()=>window.__stage48ClosedBitmapCount),1,"the bitmap decoded during a cancelled batch scan must be closed");
  await page.evaluate(()=>{window.createImageBitmap=window.__stage48OriginalCreateImageBitmap;});
  // Stage 75: exporting the selected layer while a same-bone PNG is still decoding
  // must snapshot the currently committed (old) bytes; after commit, the new bytes.
  // Fresh page: the main page's import-version counters have drifted past single
  // imports after many ZIP batches, so it can no longer accept a standalone PNG.
  const stage75Page=await context.newPage();
  stage75Page.on("pageerror",e=>errors.push(e.message));
  await stage75Page.goto("http://127.0.0.1:4173/portrait-editor.html",{waitUntil:"networkidle"});
  await stage75Page.locator("#layer-files").setInputFiles({name:"root.png",mimeType:"image/png",buffer:red});
  // Commit signal is the preview pixel, not the notice: a later import leaves
  // the same "成功导入 1 层" text behind, so notice text alone can match stale.
  await stage75Page.waitForFunction(()=>{const c=document.querySelector("#preview");if(!c)return false;const d=c.getContext("2d").getImageData(0,0,1,1).data;return d[0]===255&&d[1]===0&&d[2]===0&&d[3]===255;},null,{timeout:10000});
  await stage75Page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("成功导入 1 层"),null,{timeout:10000});
  await stage75Page.evaluate(()=>{
    window.__stage75OriginalCreateImageBitmap=window.createImageBitmap;
    window.__stage75DecodeStarted=false;window.__stage75ReleaseDecode=null;
    window.__stage75DecodeGate=new Promise(resolve=>{window.__stage75ReleaseDecode=resolve;});
    window.createImageBitmap=async function(source,...args){
      if(source?.name==="root.png"&&!window.__stage75DecodeStarted){
        window.__stage75DecodeStarted=true;
        await window.__stage75DecodeGate;
      }
      return window.__stage75OriginalCreateImageBitmap.call(this,source,...args);
    };
  });
  await stage75Page.locator("#layer-files").setInputFiles({name:"root.png",mimeType:"image/png",buffer:blue});
  await stage75Page.waitForFunction(()=>window.__stage75DecodeStarted===true,null,{timeout:10000});
  const stage75OldExportPromise=stage75Page.waitForEvent("download");
  await stage75Page.locator("#export-selected-layer").click();
  const stage75OldExport=await stage75OldExportPromise;
  assert.equal(stage75OldExport.suggestedFilename(),"root.png","export during in-flight same-bone decode must keep the selected bone filename");
  assert.deepEqual(await readFile(await stage75OldExport.path()),red,"export during in-flight same-bone decode must snapshot the old committed PNG bytes");
  await stage75Page.evaluate(()=>window.__stage75ReleaseDecode());
  // The notice still shows the red import's "成功导入 1 层", so wait for the
  // preview pixel to actually turn blue before exporting the new bytes.
  await stage75Page.waitForFunction(()=>{const c=document.querySelector("#preview");if(!c)return false;const d=c.getContext("2d").getImageData(0,0,1,1).data;return d[0]===0&&d[1]===0&&d[2]===255&&d[3]===255;},null,{timeout:10000});
  await stage75Page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("成功导入 1 层"),null,{timeout:10000});
  await stage75Page.evaluate(()=>{window.createImageBitmap=window.__stage75OriginalCreateImageBitmap;});
  const stage75NewExportPromise=stage75Page.waitForEvent("download");
  await stage75Page.locator("#export-selected-layer").click();
  const stage75NewExport=await stage75NewExportPromise;
  assert.equal(stage75NewExport.suggestedFilename(),"root.png","export after the new PNG commits must keep the selected bone filename");
  assert.deepEqual(await readFile(await stage75NewExport.path()),blue,"export after the new PNG commits must return the new PNG bytes");
  // Stage 75b: with no layer for the selected bone, export is disabled; forcing the
  // handler must show the existing notice and trigger no download.
  await stage75Page.getByRole("button",{name:"head",exact:true}).click();
  assert.equal(await stage75Page.locator("#export-selected-layer").isDisabled(),true,"export must be disabled when the selected bone has no layer");
  const stage75NoDownload=stage75Page.waitForEvent("download",{timeout:1500}).then(()=>true).catch(()=>false);
  await stage75Page.evaluate(()=>{const button=document.querySelector("#export-selected-layer");button.disabled=false;button.click();});
  await stage75Page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("请先选择已导入或已保存的骨骼图层"),null,{timeout:10000});
  assert.equal(await stage75NoDownload,false,"export with no selected layer must not trigger a download");
  await stage75Page.close();
  // Stage 76: a mask save that is still encoding when its bone is invalidated
  // (ZIP restore or PNG replacement) must never resurrect the old draft, the
  // serialized cleanup delete must run before any draft saved after the
  // invalidation, and the final IndexedDB blob must decode to the new draft.
  // All three encode sites are gated deterministically: (a) the pointerup
  // autosave's persistMaskDraft encode, (b) saveMaskDraft's direct encode
  // (not yet queued, so a new save can complete before the old gate is
  // released), and (c) the second encode inside persistMaskDraft during a
  // manual save. No fixed sleep or short-timeout catch infers that work is
  // unfinished: while a gate is held, the per-bone queue logically cannot
  // advance, so the recorded IndexedDB operation order proves it. Every
  // toBlob/IndexedDB monkeypatch is restored in the finally below.
  await page.reload({waitUntil:"networkidle"});
  await page.locator("#layer-files").setInputFiles({name:"tail-tip.png",mimeType:"image/png",buffer:red});
  await page.waitForFunction(()=>document.documentElement.dataset.maskInvalidatedBone==="tail-tip",{timeout:10000});
  const stage76SeedBlueDraft=async bone=>page.evaluate(async seedBone=>{
    const canvas=document.createElement("canvas");canvas.width=1254;canvas.height=1254;
    const ctx=canvas.getContext("2d");ctx.fillStyle="#0000ff";ctx.fillRect(0,0,1254,1254);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    const db=await new Promise((resolve,reject)=>{const open=indexedDB.open("dragon-portrait-mask-drafts",1);open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);});
    await new Promise((resolve,reject)=>{const tx=db.transaction("drafts","readwrite");tx.objectStore("drafts").put({blob,savedAt:Date.now()},seedBone);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    return [...new Uint8Array(await blob.arrayBuffer())];
  },bone);
  const stage76SeededBlueBytes=Buffer.from(await stage76SeedBlueDraft("tail-tip"));
  await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
  await page.getByRole("button",{name:"tail-tip",exact:true}).click();
  await page.locator("#load-mask-source").click();
  await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 tail-tip 的遮罩草稿"),{timeout:10000});
  assert.deepEqual(await page.locator("#mask-preview").evaluate(c=>[...c.getContext("2d").getImageData(10,10,1,1).data]),[0,0,255,255],"seeded blue tail-tip draft must load before the restore");
  await page.evaluate(()=>{
    const state={
      encodeCount:0,gateAtEncode:Number.POSITIVE_INFINITY,gateStarted:false,
      gatedCallbackFired:false,gatePromise:null,release:null,ops:[],
      originalToBlob:HTMLCanvasElement.prototype.toBlob,
      originalPut:IDBObjectStore.prototype.put,
      originalDelete:IDBObjectStore.prototype.delete,
      originalGet:IDBObjectStore.prototype.get
    };
    window.__stage76=state;
    HTMLCanvasElement.prototype.toBlob=function(callback,...args){
      state.encodeCount++;
      if(state.encodeCount===state.gateAtEncode){
        state.gateStarted=true;
        const canvas=this;
        state.gatePromise.then(()=>state.originalToBlob.call(canvas,blob=>{state.gatedCallbackFired=true;callback(blob);},...args));
        return;
      }
      return state.originalToBlob.call(this,callback,...args);
    };
    IDBObjectStore.prototype.put=function(value,key){
      if(this.name==="drafts")state.ops.push({op:"put",key,blob:value?.blob||null});
      return state.originalPut.call(this,value,key);
    };
    IDBObjectStore.prototype.delete=function(key){
      if(this.name==="drafts")state.ops.push({op:"delete",key});
      return state.originalDelete.call(this,key);
    };
    IDBObjectStore.prototype.get=function(key){
      if(this.name==="drafts")state.ops.push({op:"get",key});
      return state.originalGet.call(this,key);
    };
    window.__stage76ArmGate=offset=>{
      state.gateAtEncode=state.encodeCount+offset;
      state.gateStarted=false;state.gatedCallbackFired=false;
      state.gatePromise=new Promise(resolve=>{state.release=resolve;});
    };
    window.__stage76ReleaseGate=()=>{if(state.release)state.release();};
    window.__stage76Restore=()=>{
      HTMLCanvasElement.prototype.toBlob=state.originalToBlob;
      IDBObjectStore.prototype.put=state.originalPut;
      IDBObjectStore.prototype.delete=state.originalDelete;
      IDBObjectStore.prototype.get=state.originalGet;
      delete window.__stage76;delete window.__stage76ArmGate;
      delete window.__stage76ReleaseGate;delete window.__stage76Restore;
    };
  });
  const stage76Ops=async bone=>(await page.evaluate(()=>window.__stage76.ops.map(({op,key})=>({op,key})))).filter(entry=>entry.key===bone);
  const stage76ArmGate=offset=>page.evaluate(value=>window.__stage76ArmGate(value),offset);
  const stage76ReleaseGate=()=>page.evaluate(()=>window.__stage76ReleaseGate());
  const stage76WaitGate=()=>page.waitForFunction(()=>window.__stage76.gateStarted===true,{timeout:10000});
  const stage76ClearOps=()=>page.evaluate(()=>{window.__stage76.ops.length=0;});
  const stage76DrainFrames=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const stage76ReadDraft=async bone=>{
    const saved=await page.evaluate(async readBone=>{
      const db=await new Promise((resolve,reject)=>{const open=indexedDB.open("dragon-portrait-mask-drafts",1);open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);});
      const record=await new Promise((resolve,reject)=>{const get=db.transaction("drafts","readonly").objectStore("drafts").get(readBone);get.onsuccess=()=>resolve(get.result);get.onerror=()=>reject(get.error);});
      if(!record?.blob)return null;
      const bytes=[...new Uint8Array(await record.blob.arrayBuffer())];
      const bitmap=await createImageBitmap(record.blob);
      const canvas=document.createElement("canvas");canvas.width=1254;canvas.height=1254;
      const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close();
      return {type:record.blob.type,size:record.blob.size,bytes,pixel:[...ctx.getImageData(10,10,1,1).data]};
    },bone);
    assert.ok(saved,"IndexedDB must contain a saved draft for "+bone);
    assert.equal(saved.type,"image/png","saved draft for "+bone+" must be a PNG blob");
    assert.equal(saved.size,saved.bytes.length,"saved draft byte length must match its blob size for "+bone);
    return {...saved,bytes:Buffer.from(saved.bytes)};
  };
  const stage76PutBytes=async bone=>{
    const puts=await page.evaluate(async putBone=>{
      const recorded=window.__stage76.ops.filter(entry=>entry.op==="put"&&entry.key===putBone);
      const result=[];
      for(const entry of recorded)result.push([...new Uint8Array(await entry.blob.arrayBuffer())]);
      return result;
    },bone);
    return puts.map(bytes=>Buffer.from(bytes));
  };
  const stage76AssertFinalDraft=async(bone,seededBlueBytes,label)=>{
    const finalDraft=await stage76ReadDraft(bone);
    assert.deepEqual(finalDraft.pixel,[255,0,0,255],label+": final IndexedDB draft must decode to the new red draft, not the old blue draft");
    const putBytes=await stage76PutBytes(bone);
    assert.equal(putBytes.length,1,label+": exactly one post-invalidation put may reach IndexedDB; the gated old save must never put");
    assert.deepEqual(finalDraft.bytes,putBytes[0],label+": final IndexedDB bytes must be byte-identical to the new save's put");
    assert.notDeepEqual(finalDraft.bytes,seededBlueBytes,label+": final IndexedDB bytes must not be the seeded old blue draft");
    const ops=await stage76Ops(bone);
    const deleteIndex=ops.findIndex(entry=>entry.op==="delete");
    const putIndex=ops.findIndex(entry=>entry.op==="put");
    assert.ok(deleteIndex>=0&&putIndex>deleteIndex,label+": cleanup delete must be recorded before the new save's put");
    return finalDraft;
  };
  try{
    // (a) Pointerup autosave gated inside persistMaskDraft, then ZIP restore.
    await stage76ArmGate(1);
    await page.mouse.move(px,py);await page.mouse.down();await page.mouse.up();
    await stage76WaitGate();
    await page.evaluate(()=>{document.querySelector("#notice").textContent="";delete document.documentElement.dataset.maskInvalidatedBone;});
    await page.locator("#import-zip").setInputFiles({name:"stage76-restore.zip",mimeType:"application/zip",buffer:zip});
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("ZIP 备份恢复完成"),{timeout:10000});
    await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
    await page.getByRole("button",{name:"tail-tip",exact:true}).click();
    await page.locator("#load-mask-source").click();
    await stage76DrainFrames();
    // The held gate is the only thing ahead of the cleanup delete and the
    // reload's queue wait, so neither can have touched IndexedDB yet.
    assert.deepEqual(await stage76Ops("tail-tip"),[],"Stage76a: cleanup delete and reload read must stay queued behind the gated autosave");
    assert.notEqual(await page.locator("html").getAttribute("data-mask-invalidated-bone"),"tail-tip","Stage76a: tail-tip cleanup must not complete while the old autosave is gated");
    assert.equal((await page.locator("#notice").innerText()).includes("已载入 tail-tip 的遮罩草稿"),false,"Stage76a: reload must not finish while the old autosave is gated");
    assert.equal(await page.locator("#mask-save").isDisabled(),true,"Stage76a: saving must stay disabled until the reload completes");
    await stage76ReleaseGate();
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 tail-tip 的遮罩草稿"),{timeout:10000});
    assert.deepEqual(await page.locator("#mask-preview").evaluate(c=>[...c.getContext("2d").getImageData(10,10,1,1).data]),[255,0,0,255],"reload after ZIP restore must use the restored layer, not the pre-restore draft");
    assert.equal((await page.locator("#notice").innerText()).includes("恢复本机自动保存版本"),false,"reload after ZIP restore must not report a restored autosave");
    const stage76aOps=await stage76Ops("tail-tip");
    assert.ok(stage76aOps.findIndex(entry=>entry.op==="delete")>=0&&stage76aOps.findIndex(entry=>entry.op==="delete")<stage76aOps.findIndex(entry=>entry.op==="get"),"Stage76a: cleanup delete must run before the reload reads IndexedDB");
    assert.equal(stage76aOps.some(entry=>entry.op==="put"),false,"Stage76a: the gated pre-restore autosave must not put after release");
    // A draft saved after the restore must survive the cleanup delete.
    const stage76aSavedBefore=Number(await page.locator("html").getAttribute("data-mask-saved-version")||0);
    await page.mouse.move(px,py);await page.mouse.down();await page.mouse.up();
    await page.waitForFunction(previous=>Number(document.documentElement.dataset.maskSavedVersion||0)>previous,stage76aSavedBefore,{timeout:10000});
    await stage76AssertFinalDraft("tail-tip",stage76SeededBlueBytes,"Stage76a");

    // (b) Manual save gated at saveMaskDraft's direct encode. That encode is
    // not queued yet, so invalidation, reload and a complete new save all
    // finish before the old gate is released; releasing it afterwards must
    // neither persist the old blue draft nor replace the new layer.
    const stage76bSeededBlueBytes=Buffer.from(await stage76SeedBlueDraft("wing-left"));
    await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
    await page.getByRole("button",{name:"wing-left",exact:true}).click();
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 wing-left 的遮罩草稿"),{timeout:10000});
    assert.deepEqual(await page.locator("#mask-preview").evaluate(c=>[...c.getContext("2d").getImageData(10,10,1,1).data]),[0,0,255,255],"Stage76b: seeded blue wing-left draft must load before the manual save");
    await stage76ClearOps();
    await stage76ArmGate(1);
    await page.locator("#mask-save").click();
    await stage76WaitGate();
    await page.evaluate(()=>{document.querySelector("#notice").textContent="";delete document.documentElement.dataset.maskInvalidatedBone;});
    await page.locator("#layer-files").setInputFiles({name:"wing-left.png",mimeType:"image/png",buffer:red});
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("成功导入 1 层"),{timeout:10000});
    await page.waitForFunction(()=>document.documentElement.dataset.maskInvalidatedBone==="wing-left",{timeout:10000});
    await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
    await page.locator("#load-mask-source").click();
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 wing-left 的遮罩草稿"),{timeout:10000});
    assert.deepEqual(await page.locator("#mask-preview").evaluate(c=>[...c.getContext("2d").getImageData(10,10,1,1).data]),[255,0,0,255],"Stage76b: reload after PNG replacement must use the new red layer, not the old blue draft");
    assert.equal((await page.locator("#notice").innerText()).includes("恢复本机自动保存版本"),false,"Stage76b: reload after PNG replacement must not report a restored autosave");
    await page.locator("#mask-save").click();
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已保存 wing-left 的透明 PNG"),{timeout:10000});
    const stage76bDraftBeforeRelease=await stage76AssertFinalDraft("wing-left",stage76bSeededBlueBytes,"Stage76b before old-gate release");
    const stage76bExportBeforePromise=page.waitForEvent("download",{timeout:15000});
    await page.locator("#export-selected-layer").click();
    const stage76bExportBefore=await stage76bExportBeforePromise;
    assert.equal(stage76bExportBefore.suggestedFilename(),"wing-left.png");
    const stage76bLayerBytesBefore=await readFile(await stage76bExportBefore.path());
    await stage76ReleaseGate();
    await page.waitForFunction(()=>window.__stage76.gatedCallbackFired===true,{timeout:10000});
    await stage76DrainFrames();
    const stage76bDraftAfterRelease=await stage76AssertFinalDraft("wing-left",stage76bSeededBlueBytes,"Stage76b after old-gate release");
    assert.deepEqual(stage76bDraftAfterRelease.bytes,stage76bDraftBeforeRelease.bytes,"Stage76b: releasing the old direct encode must not change the new IndexedDB draft");
    const stage76bExportAfterPromise=page.waitForEvent("download",{timeout:15000});
    await page.locator("#export-selected-layer").click();
    const stage76bExportAfter=await stage76bExportAfterPromise;
    assert.deepEqual(await readFile(await stage76bExportAfter.path()),stage76bLayerBytesBefore,"Stage76b: releasing the old direct encode must not resurrect the old layer");

    // (c) Manual save whose direct encode passes but whose persistMaskDraft
    // encode is gated, then PNG replacement queues cleanup behind it.
    const stage76cSeededBlueBytes=Buffer.from(await stage76SeedBlueDraft("wing-right"));
    await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
    await page.getByRole("button",{name:"wing-right",exact:true}).click();
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 wing-right 的遮罩草稿"),{timeout:10000});
    assert.deepEqual(await page.locator("#mask-preview").evaluate(c=>[...c.getContext("2d").getImageData(10,10,1,1).data]),[0,0,255,255],"Stage76c: seeded blue wing-right draft must load before the manual save");
    await stage76ClearOps();
    const stage76cEncodeBefore=await page.evaluate(()=>window.__stage76.encodeCount);
    await stage76ArmGate(2);
    await page.locator("#mask-save").click();
    await stage76WaitGate();
    assert.equal(await page.evaluate(()=>window.__stage76.encodeCount),stage76cEncodeBefore+2,"Stage76c: direct encode must pass and the persistMaskDraft encode must be the gated second encode");
    await page.evaluate(()=>{document.querySelector("#notice").textContent="";delete document.documentElement.dataset.maskInvalidatedBone;});
    await page.locator("#layer-files").setInputFiles({name:"wing-right.png",mimeType:"image/png",buffer:red});
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("成功导入 1 层"),{timeout:10000});
    await page.evaluate(()=>{document.querySelector("#notice").textContent="";});
    await page.locator("#load-mask-source").click();
    await stage76DrainFrames();
    assert.deepEqual(await stage76Ops("wing-right"),[],"Stage76c: cleanup delete and reload read must stay queued behind the gated persist encode");
    assert.notEqual(await page.locator("html").getAttribute("data-mask-invalidated-bone"),"wing-right","Stage76c: wing-right cleanup must not complete while the persist encode is gated");
    assert.equal((await page.locator("#notice").innerText()).includes("已载入 wing-right 的遮罩草稿"),false,"Stage76c: reload must not finish while the persist encode is gated");
    assert.equal(await page.locator("#mask-save").isDisabled(),true,"Stage76c: saving must stay disabled until the reload completes");
    await stage76ReleaseGate();
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已载入 wing-right 的遮罩草稿"),{timeout:10000});
    assert.deepEqual(await page.locator("#mask-preview").evaluate(c=>[...c.getContext("2d").getImageData(10,10,1,1).data]),[255,0,0,255],"Stage76c: reload after PNG replacement must use the new red layer, not the old blue draft");
    assert.equal((await page.locator("#notice").innerText()).includes("恢复本机自动保存版本"),false,"Stage76c: reload after PNG replacement must not report a restored autosave");
    const stage76cOps=await stage76Ops("wing-right");
    assert.ok(stage76cOps.findIndex(entry=>entry.op==="delete")>=0&&stage76cOps.findIndex(entry=>entry.op==="delete")<stage76cOps.findIndex(entry=>entry.op==="get"),"Stage76c: cleanup delete must run before the reload reads IndexedDB");
    assert.equal(stage76cOps.some(entry=>entry.op==="put"),false,"Stage76c: the gated pre-replacement persist must not put after release");
    await page.locator("#mask-save").click();
    await page.waitForFunction(()=>document.querySelector("#notice")?.textContent.includes("已保存 wing-right 的透明 PNG"),{timeout:10000});
    await stage76AssertFinalDraft("wing-right",stage76cSeededBlueBytes,"Stage76c");
  }finally{
    await page.evaluate(()=>{
      window.__stage76ReleaseGate?.();
      window.__stage76Restore?.();
    }).catch(()=>{});
  }
  assert.deepEqual(errors,[],"portrait editor raised uncaught browser errors");
  console.log("PASS: portrait editor mobile Chromium smoke — 35-bone import, dimension rejection, visibility, z-order, pivot editing, PNG composite export, ZIP packaging and 35-layer manifest export.");
  await context.close();
}finally{if(browser)await browser.close();server.kill("SIGTERM");}
