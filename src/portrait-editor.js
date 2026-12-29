const WIDTH=1254,HEIGHT=1254;
const BONES=["root","pelvis","spine","chest","neck","head","ear-left","ear-right","horn-left","horn-right","hair-back","hair-side-left","hair-side-right","hair-bang-left","hair-bang-right","arm-left","forearm-left","hand-left","arm-right","forearm-right","hand-right","leg-left","shin-left","foot-left","leg-right","shin-right","foot-right","tail-base","tail-mid","tail-tip","wing-left","wing-right","skirt-left","skirt-right","companion"];
const layers=new Map(),layerEpochs=new Map(),maskLayerSaveVersions=new Map(),layerImportVersions=new Map(),layerImportRequests=new Map();
let layerBatchVersion=0,layerQaRequestVersion=0,activeLayerQaRequest=null,lastRenderedQaSelection=undefined;
let order=[...BONES],selected=null,master=null;
let maskDraft=null,maskMode="erase",maskPainting=false,maskPanMode=false,maskPanning=false,maskPanStart=null,maskStrokeBefore=null,maskStrokeBone=null,maskStrokeDraft=null;
let maskZoom=1,maskPanX=0,maskPanY=0,maskLoadVersion=0;
const maskDrafts=new Map(),maskHistory=new Map(),maskRedo=new Map();
const HISTORY_LIMIT=20;
const MASK_DB_NAME="dragon-portrait-mask-drafts";
let maskDbPromise=null,masterLoadPromise=null,masterLoadController=null,editorClosing=false;
function openMaskDraftDb(){
  if(!("indexedDB" in window))return Promise.reject(new Error("当前浏览器不支持本地草稿存储"));
  if(!maskDbPromise)maskDbPromise=new Promise((resolve,reject)=>{
    const request=indexedDB.open(MASK_DB_NAME,1);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("drafts"))db.createObjectStore("drafts");};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error("无法打开本地草稿数据库"));
  });
  return maskDbPromise;
}
async function readSavedMaskDraft(bone){
  const db=await openMaskDraftDb();
  return new Promise((resolve,reject)=>{
    const request=db.transaction("drafts","readonly").objectStore("drafts").get(bone);
    request.onsuccess=()=>resolve(request.result||null);
    request.onerror=()=>reject(request.error||new Error("读取本地草稿失败"));
  });
}
const maskSaveQueues=new Map(),maskDraftEpochs=new Map();
let maskSaveVersion=0,maskCompletedSaveVersion=0;
function persistMaskDraft(bone,draft){
  if(!bone||!draft)return Promise.resolve();
  const saveVersion=++maskSaveVersion,saveEpoch=maskDraftEpochs.get(bone)||0;
  document.documentElement.dataset.maskSaveRequestedVersion=String(saveVersion);
  const previous=maskSaveQueues.get(bone)||Promise.resolve();
  const next=previous.catch(()=>{}).then(async()=>{
    if((maskDraftEpochs.get(bone)||0)!==saveEpoch)return;
    const blob=await new Promise(resolve=>draft.toBlob(resolve,"image/png"));
    if((maskDraftEpochs.get(bone)||0)!==saveEpoch)return;
    if(!blob)throw new Error("草稿 PNG 编码失败");
    const db=await openMaskDraftDb();
    if((maskDraftEpochs.get(bone)||0)!==saveEpoch)return;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("drafts","readwrite");
      tx.objectStore("drafts").put({blob,savedAt:Date.now()},bone);
      tx.oncomplete=()=>{
        maskCompletedSaveVersion=Math.max(maskCompletedSaveVersion,saveVersion);
        document.documentElement.dataset.maskSavedVersion=String(maskCompletedSaveVersion);
        resolve();
      };
      tx.onerror=()=>reject(tx.error||new Error("本地草稿写入失败"));
      tx.onabort=()=>reject(tx.error||new Error("本地草稿写入中断"));
    });
  });
  maskSaveQueues.set(bone,next);
  return next.finally(()=>{if(maskSaveQueues.get(bone)===next)maskSaveQueues.delete(bone);});
}
function removeSavedMaskDraft(bone){
  if(!bone)return Promise.resolve();
  maskDraftEpochs.set(bone,(maskDraftEpochs.get(bone)||0)+1);
  // Serialize deletion with saves on the same per-bone queue. A save requested
  // after invalidation must run after this delete, never race ahead of it.
  const previous=maskSaveQueues.get(bone)||Promise.resolve();
  const next=previous.catch(()=>{}).then(async()=>{
    const db=await openMaskDraftDb();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("drafts","readwrite");
      tx.objectStore("drafts").delete(bone);
      tx.oncomplete=()=>resolve();
      tx.onerror=()=>reject(tx.error||new Error("删除本地草稿失败"));
      tx.onabort=()=>reject(tx.error||new Error("删除本地草稿事务中断"));
    });
  });
  maskSaveQueues.set(bone,next);
  return next.finally(()=>{if(maskSaveQueues.get(bone)===next)maskSaveQueues.delete(bone);});
}
function invalidateMaskEditorState(bone){
  maskDraftEpochs.set(bone,(maskDraftEpochs.get(bone)||0)+1);
  maskDrafts.delete(bone);maskHistory.delete(bone);maskRedo.delete(bone);
  if(selected===bone){maskDraft=null;maskLoadVersion++;$("mask-save").disabled=true;updateHistoryButtons();}
  removeSavedMaskDraft(bone).then(()=>{document.documentElement.dataset.maskInvalidatedBone=bone;}).catch(error=>note("旧蒙版草稿清理失败："+error.message,true));
}
async function ensureMasterLoaded(){
  if(editorClosing)throw new Error("编辑器已关闭");
  if(master)return master;
  if(!masterLoadPromise){
    const controller=new AbortController();
    masterLoadController=controller;
    masterLoadPromise=(async()=>{
      const response=await fetch("./assets/银白龙姬与云灵伙伴(2).png",{signal:controller.signal});
      if(!response.ok)throw new Error("主立绘参考图请求失败："+response.status);
      const bitmap=await createImageBitmap(await response.blob());
      if(editorClosing){bitmap.close?.();throw new Error("编辑器已关闭");}
      if(!master)master=bitmap;else bitmap.close?.();
      return master;
    })().finally(()=>{
      if(masterLoadController===controller)masterLoadController=null;
      masterLoadPromise=null;
    });
  }
  return masterLoadPromise;
}
function historyFor(map,bone){if(!map.has(bone))map.set(bone,[]);return map.get(bone);}
function updateHistoryButtons(){const undo=historyFor(maskHistory,selected),redo=historyFor(maskRedo,selected);$("mask-undo").disabled=!maskDraft||undo.length===0;$("mask-redo").disabled=!maskDraft||redo.length===0;}
function applyMaskView(){maskPreview.style.transform=`translate(${maskPanX}px,${maskPanY}px) scale(${maskZoom})`;$("mask-zoom-value").textContent=Math.round(maskZoom*100)+"%";}
function setMaskBackground(mode){if(!["checker","light","dark"].includes(mode))return;const wrap=maskPreview.closest(".mask-canvas-wrap");wrap.dataset.maskBackground=mode;document.querySelectorAll("[data-mask-background]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.maskBackground===mode)));}
const $=id=>document.getElementById(id);
const maskPreview=$("mask-preview"),maskPreviewCtx=maskPreview.getContext("2d",{alpha:true});
const canvas=$("preview"),ctx=canvas.getContext("2d",{alpha:true});
const note=(message,isError=false)=>{$("notice").textContent=message;$("notice").style.color=isError?"#ffb0b0":"#ffd0e4";};
const basename=name=>name.split(/[\\/]/).pop().replace(/\.png$/i,"").toLowerCase();
const revoke=layer=>{if(layer?.url)URL.revokeObjectURL(layer.url);};
function render(){
  ctx.clearRect(0,0,WIDTH,HEIGHT);
  if($("show-master").checked&&master){ctx.save();ctx.globalAlpha=.34;ctx.drawImage(master,0,0,WIDTH,HEIGHT);ctx.restore();}
  for(const bone of order){const layer=layers.get(bone);if(!layer?.visible)continue;ctx.save();ctx.globalAlpha=layer.opacity;ctx.drawImage(layer.bitmap,0,0,WIDTH,HEIGHT);ctx.restore();}
  $("canvas-count").textContent=`${layers.size} / 35 层`;
  $("export-composite").disabled=layers.size===0;
  $("export-zip").disabled=layers.size===0;
  $("export-manifest").disabled=layers.size!==35;
  $("check-count").textContent=`${layers.size} / 35 个骨骼 PNG 已导入`;
  $("check-size").textContent=layers.size? "所有已导入图层均为 1254 × 1254":"统一画布尺寸尚未检查";
  $("check-pivot").textContent=`Pivot 人工复核：${[...layers.values()].filter(layer=>layer.pivotReviewed===true).length}/35；复核标记不代表素材质量验收`;
  renderList();renderSettings();
}
function renderList(){
  const list=$("layer-list");list.replaceChildren();
  for(const bone of order){
    const layer=layers.get(bone);const row=document.createElement("div");row.className="layer-row"+(selected===bone?" selected":"");
    const visible=document.createElement("input");visible.type="checkbox";visible.checked=!!layer?.visible;visible.disabled=!layer;visible.setAttribute("aria-label",bone+" 可见");
    visible.addEventListener("change",()=>{layer.visible=visible.checked;render();});
    const name=document.createElement("button");name.type="button";name.textContent=bone;name.addEventListener("click",()=>{selected=bone;layerQaRequestVersion++;activeLayerQaRequest=null;render();if(master)loadMaskForSelected();});
    const state=document.createElement("span");state.className="layer-state"+(layer?" ready":"");state.textContent=layer?"已导入":"待导入";
    row.append(visible,name,state);list.append(row);
  }
}
function renderSettings(){
  // Centralize invalidation for every selection transition, including imports and restores.
  if(lastRenderedQaSelection!==selected){lastRenderedQaSelection=selected;layerQaRequestVersion++;activeLayerQaRequest=null;}
  const layer=layers.get(selected);$("selected-name").textContent=layer?selected:"尚未选择图层";
  for(const id of ["layer-opacity","pivot-x","pivot-y","move-up","move-down","remove-layer","inspect-selected-layer"])$(id).disabled=!layer;
  $("export-selected-layer").disabled=!layer;
  if(!layer){$("opacity-value").textContent="100%";$("layer-opacity").value=100;const review=$("pivot-reviewed");if(review){review.checked=false;review.disabled=true;}return;}
  $("layer-opacity").value=Math.round(layer.opacity*100);$("opacity-value").textContent=`${Math.round(layer.opacity*100)}%`;
  $("pivot-x").value=layer.pivotX;$("pivot-y").value=layer.pivotY;const review=$("pivot-reviewed");if(review){review.checked=layer.pivotReviewed===true;review.disabled=false;}
  const index=order.indexOf(selected);$("move-up").disabled=index<=0;$("move-down").disabled=index===order.length-1;
}
async function importFiles(files){
  ++layerBatchVersion;
  let accepted=0,ignored=[];
  for(const file of files){
    const bone=basename(file.name);
    if(!BONES.includes(bone)){ignored.push(file.name+"（文件名不匹配）");continue;}
    const requestVersion=(layerImportRequests.get(bone)||0)+1;layerImportRequests.set(bone,requestVersion);
    if(file.type&&file.type!=="image/png"){ignored.push(file.name+"（不是 PNG）");continue;}
    if(file.size<24){ignored.push(file.name+"（PNG 文件不完整）");continue;}
    let header;
    try{header=new Uint8Array(await file.slice(0,24).arrayBuffer());}
    catch{ignored.push(file.name+"（无法读取文件头）");continue;}
    const signature=[137,80,78,71,13,10,26,10];
    if(!signature.every((value,index)=>header[index]===value)){ignored.push(file.name+"（PNG 签名无效）");continue;}
    const dimensions=new DataView(header.buffer,header.byteOffset,header.byteLength);
    const width=dimensions.getUint32(16,false),height=dimensions.getUint32(20,false);
    if(width!==WIDTH||height!==HEIGHT){ignored.push(file.name+`（尺寸 ${width}×${height}）`);continue;}
    const importVersion=Math.max(requestVersion,layerImportVersions.get(bone)||0);
    if(importVersion!==requestVersion)continue;
    layerImportVersions.set(bone,importVersion);
    const isLatestImport=()=>layerImportVersions.get(bone)===importVersion;
    let bitmap;
    try{bitmap=await createImageBitmap(file,{resizeWidth:628,resizeHeight:628,resizeQuality:"high"});}catch{if(isLatestImport())ignored.push(file.name+"（无法解码）");continue;}
    if(!isLatestImport()){bitmap.close?.();continue;}
    layerEpochs.set(bone,(layerEpochs.get(bone)||0)+1);maskLayerSaveVersions.set(bone,(maskLayerSaveVersions.get(bone)||0)+1);
    invalidateMaskEditorState(bone);
    const old=layers.get(bone);revoke(old);old?.bitmap.close?.();
    layers.set(bone,{bone,blob:file,bitmap,url:URL.createObjectURL(file),visible:true,opacity:1,pivotX:627,pivotY:627,pivotReviewed:false});
    selected=bone;accepted++;
  }
  $("layer-files").value="";
  render();
  note(`成功导入 ${accepted} 层。${ignored.length?" 未导入："+ignored.join("、"):""}`,ignored.length>0);
}

async function loadMaskForSelected(){
  const bone=selected,loadVersion=++maskLoadVersion,draftEpoch=maskDraftEpochs.get(bone)||0;
  if(!bone){note("请先在骨骼列表中选择一个部位。",true);return;}
  const isCurrent=()=>loadVersion===maskLoadVersion&&selected===bone&&(maskDraftEpochs.get(bone)||0)===draftEpoch;
  try{
    await ensureMasterLoaded();
    if(!isCurrent())return;
    if(!maskDrafts.has(bone)){
      // Wait out any queued save/cleanup for this bone so the read cannot
      // resurrect a draft that invalidation is about to delete.
      const pending=maskSaveQueues.get(bone);
      if(pending)await pending.catch(()=>{});
      if(!isCurrent())return;
      const draft=document.createElement("canvas");draft.width=WIDTH;draft.height=HEIGHT;
      const draftCtx=draft.getContext("2d",{alpha:true});
      const saved=await readSavedMaskDraft(bone);
      if(!isCurrent())return;
      if(saved?.blob){
        const bitmap=await createImageBitmap(saved.blob);
        try{draftCtx.drawImage(bitmap,0,0,WIDTH,HEIGHT);}finally{bitmap.close?.();}
      }else{
        const existing=layers.get(bone);
        if(existing?.blob){
          const bitmap=await createImageBitmap(existing.blob);
          try{draftCtx.drawImage(bitmap,0,0,WIDTH,HEIGHT);}finally{bitmap.close?.();}
        }else draftCtx.drawImage(master,0,0,WIDTH,HEIGHT);
      }
      if(!isCurrent())return;
      maskDrafts.set(bone,draft);
    }
    if(!isCurrent())return;
    maskDraft=maskDrafts.get(bone);
    renderMaskPreview();
    $("mask-save").disabled=false;
    const saved=await readSavedMaskDraft(bone);
    if(!isCurrent())return;
    note("已载入 "+bone+" 的遮罩草稿。"+(saved?.savedAt?"已恢复本机自动保存版本。":"首次编辑时会自动保存到本机。"));
  }catch(error){if(isCurrent())note("无法载入遮罩底图："+error.message,true);}
}
function renderMaskPreview(){
  maskPreviewCtx.clearRect(0,0,WIDTH,HEIGHT);
  const wrap=maskPreview.closest(".mask-canvas-wrap");
  wrap?.classList.toggle("active",!!maskDraft);
  if(maskDraft)maskPreviewCtx.drawImage(maskDraft,0,0);
  updateHistoryButtons();applyMaskView();
}
function setMaskMode(mode){
  maskMode=mode;
  $("mask-erase").setAttribute("aria-pressed",String(mode==="erase"));
  $("mask-restore").setAttribute("aria-pressed",String(mode==="restore"));
}
function paintMask(event){
  if(maskPanning&&maskPanStart){maskPanX=maskPanStart.x+(event.clientX-maskPanStart.clientX);maskPanY=maskPanStart.y+(event.clientY-maskPanStart.clientY);applyMaskView();return;}
  if(!maskPainting||!maskDraft)return;
  const rect=maskPreview.getBoundingClientRect();
  const x=(event.clientX-rect.left)*WIDTH/rect.width;
  const y=(event.clientY-rect.top)*HEIGHT/rect.height;
  const radius=Number($("mask-brush-size").value)/2;
  const ctx=maskDraft.getContext("2d");
  ctx.save();
  ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.closePath();
  if(maskMode==="erase"){ctx.globalCompositeOperation="destination-out";ctx.fill();}
  else{ctx.clip();ctx.drawImage(master,0,0,WIDTH,HEIGHT);}
  ctx.restore();
  renderMaskPreview();
}
async function saveMaskDraft(){
  const bone=selected,draft=maskDraft;
  if(!bone||!draft)return;
  const epoch=layerEpochs.get(bone)||0,draftEpoch=maskDraftEpochs.get(bone)||0,saveVersion=(maskLayerSaveVersions.get(bone)||0)+1;
  maskLayerSaveVersions.set(bone,saveVersion);
  const isCurrent=()=>maskDrafts.get(bone)===draft&&(layerEpochs.get(bone)||0)===epoch&&(maskDraftEpochs.get(bone)||0)===draftEpoch&&maskLayerSaveVersions.get(bone)===saveVersion;
  const blob=await new Promise(resolve=>draft.toBlob(resolve,"image/png"));
  if(!blob)throw new Error("遮罩 PNG 编码失败");
  if(!isCurrent())return;
  let persistenceError=null;
  try{await persistMaskDraft(bone,draft);}catch(error){persistenceError=error;}
  if(!isCurrent())return;
  const bitmap=await createImageBitmap(blob,{resizeWidth:628,resizeHeight:628,resizeQuality:"high"});
  if(!isCurrent()){bitmap.close?.();return;}
  const old=layers.get(bone);
  const url=URL.createObjectURL(blob);
  revoke(old);old?.bitmap.close?.();
  layers.set(bone,{bone,blob,bitmap,url,visible:old?.visible??true,opacity:old?.opacity??1,pivotX:old?.pivotX??627,pivotY:old?.pivotY??627,pivotReviewed:false});
  render();
  if(selected===bone&&maskDraft===draft){
    note(persistenceError?"图层已保存，但本机自动保存失败："+persistenceError.message:"已保存 "+bone+" 的透明 PNG。请检查边缘与遮挡区域；Pivot 仍需单独校准。",!!persistenceError);
  }
}
function download(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function zipStore(entries){
  const encoder=new TextEncoder();const locals=[],centrals=[];let offset=0;
  for(const entry of entries){
    const name=encoder.encode(entry.name),data=entry.data,crc=crc32(data),local=new Uint8Array(30+name.length+data.length),lv=new DataView(local.buffer);
    lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);lv.setUint32(14,crc,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,name.length,true);local.set(name,30);local.set(data,30+name.length);locals.push(local);
    const central=new Uint8Array(46+name.length),cv=new DataView(central.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint32(42,offset,true);central.set(name,46);centrals.push(central);offset+=local.length;
  }
  const centralSize=centrals.reduce((sum,x)=>sum+x.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);
  return new Blob([...locals,...centrals,end],{type:"application/zip"});
}
async function importZipBackup(file){
  const batchVersion=++layerBatchVersion;
  for(const bone of BONES)layerImportVersions.set(bone,(layerImportVersions.get(bone)||0)+1);
  const isCurrentBatch=()=>layerBatchVersion===batchVersion;
  const MAX_ZIP_BYTES=256*1024*1024,MAX_PNG_BYTES=16*1024*1024,MAX_MANIFEST_BYTES=1024*1024;
  if(!file||!file.name.toLowerCase().endsWith(".zip"))throw new Error("请选择 ZIP 备份文件");
  if(file.size>MAX_ZIP_BYTES)throw new Error("ZIP 备份超过 256 MiB 安全上限");
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(!isCurrentBatch())return;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=o=>{if(o<0||o+2>bytes.length)throw new Error("ZIP 结构越界");return view.getUint16(o,true);};
  const u32=o=>{if(o<0||o+4>bytes.length)throw new Error("ZIP 结构越界");return view.getUint32(o,true);};
  const rejectZip64Extra=(start,length)=>{let offset=start,end=start+length;while(offset<end){if(offset+4>end)throw new Error("ZIP 扩展字段格式无效");const id=u16(offset),size=u16(offset+2);offset+=4;if(offset+size>end)throw new Error("ZIP 扩展字段长度无效");if(id===0x0001)throw new Error("暂不支持 ZIP64 备份");offset+=size;}};
  let eocd=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(u32(i)!==0x06054b50)continue;const candidateComment=u16(i+20);if(i+22+candidateComment!==bytes.length)continue;const candidateSize=u32(i+12),candidateOffset=u32(i+16),candidateCentralEnd=candidateOffset+candidateSize;const hasZip64Locator=i>=20&&u32(i-20)===0x07064b50;const hasZip64End=hasZip64Locator&&i>=76&&u32(i-76)===0x06064b50&&candidateCentralEnd===i-76;if(candidateCentralEnd===i||hasZip64End){eocd=i;break;}}
  if(eocd<0)throw new Error("找不到有效的 ZIP 目录结束记录");
  if(eocd>=20&&u32(eocd-20)===0x07064b50)throw new Error("暂不支持 ZIP64 备份");
  if(u16(eocd+4)!==0||u16(eocd+6)!==0)throw new Error("暂不支持多磁盘 ZIP");
  const diskCount=u16(eocd+8),count=u16(eocd+10),centralSize=u32(eocd+12),centralOffset=u32(eocd+16),commentLength=u16(eocd+20);
  if(eocd+22+commentLength!==bytes.length)throw new Error("ZIP 结束记录长度无效");
  if(diskCount===0xffff||count===0xffff||centralSize===0xffffffff||centralOffset===0xffffffff)throw new Error("暂不支持 ZIP64 备份");
  if(diskCount!==count)throw new Error("ZIP 磁盘条目数与总条目数不匹配");
  if(count<36||count>72||centralOffset+centralSize!==eocd||centralOffset>eocd)throw new Error("备份条目数量超出安全范围或缺少完整 35 层与清单");
  const entries=new Map(),localRanges=[];let cursor=centralOffset;
  for(let i=0;i<count;i++){
    if(u32(cursor)!==0x02014b50)throw new Error("ZIP 中央目录签名无效");
    const flags=u16(cursor+8),method=u16(cursor+10),crc=u32(cursor+16),compressed=u32(cursor+20),uncompressed=u32(cursor+24);
    const nameLength=u16(cursor+28),extraLength=u16(cursor+30),comment=u16(cursor+32),disk=u16(cursor+34),localOffset=u32(cursor+42);
    const centralEnd=cursor+46+nameLength+extraLength+comment;
    if(centralEnd>eocd||centralEnd<cursor)throw new Error("ZIP 中央目录条目越界");
    const name= new TextDecoder().decode(bytes.subarray(cursor+46,cursor+46+nameLength));
    rejectZip64Extra(cursor+46+nameLength,extraLength);
    if(disk!==0||(flags&~0x0800)!==0||method!==0||compressed!==uncompressed)throw new Error("ZIP 条目格式不受支持："+name);
    const isManifest=name==="portrait-layers.draft.json";
    if(isManifest?uncompressed>MAX_MANIFEST_BYTES:uncompressed>MAX_PNG_BYTES)throw new Error("ZIP 条目超过安全体积上限："+name);
    if(localOffset>=centralOffset||localOffset+30>centralOffset)throw new Error("ZIP 本地文件头越界："+name);
    if(entries.has(name))throw new Error("ZIP 存在重复文件名："+name);
    if(u32(localOffset)!==0x04034b50)throw new Error("ZIP 本地文件头无效："+name);
    const localFlags=u16(localOffset+6),localMethod=u16(localOffset+8),localCrc=u32(localOffset+14),localCompressed=u32(localOffset+18),localUncompressed=u32(localOffset+22);
    const localNameLength=u16(localOffset+26),localExtraLength=u16(localOffset+28);
    if(localOffset+30+localNameLength+localExtraLength>centralOffset)throw new Error("ZIP 本地文件名或扩展区越界："+name);
    const localName=new TextDecoder().decode(bytes.subarray(localOffset+30,localOffset+30+localNameLength));
    rejectZip64Extra(localOffset+30+localNameLength,localExtraLength);
    if(localFlags!==flags||localMethod!==method||localCrc!==crc||localCompressed!==compressed||localUncompressed!==uncompressed||localName!==name)throw new Error("ZIP 本地与中央目录不一致："+name);
    const start=localOffset+30+localNameLength+localExtraLength,end=start+compressed;
    if(end>centralOffset||end<start)throw new Error("ZIP 文件数据越界："+name);
    localRanges.push({start:localOffset,end,name});
    const data=bytes.slice(start,end);if(crc32(data)!==crc)throw new Error("CRC-32 校验失败："+name);
    entries.set(name,data);cursor=centralEnd;
  }
  if(cursor!==centralOffset+centralSize)throw new Error("ZIP 中央目录长度不匹配");
  localRanges.sort((a,b)=>a.start-b.start);
  for(let i=1;i<localRanges.length;i++)if(localRanges[i].start<localRanges[i-1].end)throw new Error("ZIP 本地文件记录互相重叠："+localRanges[i].name);
  const manifestBytes=entries.get("portrait-layers.draft.json");if(!manifestBytes)throw new Error("备份缺少图层清单");
  let manifest;
  try{manifest=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(manifestBytes));}
  catch{throw new Error("图层清单不是有效 UTF-8 JSON");}
  if(!manifest||typeof manifest!=="object"||Array.isArray(manifest)||!manifest.canvas||typeof manifest.canvas!=="object"||manifest.canvas.width!==WIDTH||manifest.canvas.height!==HEIGHT||!["all-images-present-pivots-unverified","all-images-present-pivots-reviewed"].includes(manifest.status)||!Array.isArray(manifest.layers)||manifest.layers.length!==35)throw new Error("图层清单规格无效或并非完整 35 层备份");
  const expectedNames=new Set(["portrait-layers.draft.json",...BONES.map(bone=>"assets/portrait-layers/"+bone+".png")]);
  if(entries.size!==36||[...entries.keys()].some(name=>!expectedNames.has(name))||[...expectedNames].some(name=>!entries.has(name)))throw new Error("备份文件集合与 35 层骨骼清单不一致");
  for(let i=0;i<BONES.length;i++){
    const meta=manifest.layers[i],bone=BONES[i],path="assets/portrait-layers/"+bone+".png";
    if(!meta||typeof meta!=="object"||Array.isArray(meta)||meta.bone!==bone||meta.src!=="./"+path||meta.width!==WIDTH||meta.height!==HEIGHT||meta.zIndex!==i||meta.available!==true)throw new Error("图层清单顺序、字段或 PNG 路径无效："+bone);
    for(const key of ["pivotX","pivotY"]){const value=meta[key];if(value!==null&&(typeof value!=="number"||!Number.isFinite(value)||value<0||value>= (key==="pivotX"?WIDTH:HEIGHT)))throw new Error("Pivot 数据超出画布或格式无效："+bone);}
    if(meta.visible!==undefined&&typeof meta.visible!=="boolean")throw new Error("图层可见状态格式无效："+bone);
    if(meta.opacity!==undefined&&(typeof meta.opacity!=="number"||!Number.isFinite(meta.opacity)||meta.opacity<0||meta.opacity>1))throw new Error("图层透明度必须是 0 到 1 之间的有限数值："+bone);
    if(meta.pivotReviewed!==undefined&&typeof meta.pivotReviewed!=="boolean")throw new Error("Pivot 复核状态必须是布尔值："+bone);
  }
  if(manifest.status==="all-images-present-pivots-reviewed"&&manifest.layers.some(meta=>meta.pivotReviewed!==true))throw new Error("清单声明 Pivot 已全部复核，但存在未复核图层");
  const staged=new Map(),stagedOrder=[];
  try{
    for(let i=0;i<manifest.layers.length;i++){
      const meta=manifest.layers[i],bone=BONES[i],path="assets/portrait-layers/"+bone+".png",data=entries.get(path);
      if(data.length<24||![137,80,78,71,13,10,26,10].every((v,j)=>data[j]===v))throw new Error("PNG 签名无效："+bone);
      const pngView=new DataView(data.buffer,data.byteOffset,data.byteLength);
      if(pngView.getUint32(16,false)!==WIDTH||pngView.getUint32(20,false)!==HEIGHT)throw new Error("PNG 尺寸无效："+bone);
      const blob=new Blob([data],{type:"image/png"}),bitmap=await createImageBitmap(blob);
      if(!isCurrentBatch()){bitmap.close?.();throw new Error("ZIP 导入已被更新的 PNG/ZIP 导入请求取消");}
      if(bitmap.width!==WIDTH||bitmap.height!==HEIGHT){bitmap.close?.();throw new Error("PNG 解码尺寸无效："+bone);}
      const pivotX=meta.pivotX===null?627:meta.pivotX,pivotY=meta.pivotY===null?627:meta.pivotY;
      staged.set(bone,{bone,blob,bitmap,url:URL.createObjectURL(blob),visible:meta.visible??true,opacity:meta.opacity??1,pivotX,pivotY,pivotReviewed:meta.pivotReviewed===true});stagedOrder.push(bone);
    }
    if(!isCurrentBatch())throw new Error("ZIP 导入已被更新的 PNG/ZIP 导入请求取消");
    // Keep the previous session alive until the staged session has rendered successfully.
    const previousLayers=[...layers.entries()],previousOrder=order,previousSelected=selected;
    layers.clear();for(const [bone,layer] of staged)layers.set(bone,layer);
    order=stagedOrder;selected=order[0]||null;
    try{render();}
    catch(renderError){
      layers.clear();for(const [bone,layer] of previousLayers)layers.set(bone,layer);
      order=previousOrder;selected=previousSelected;
      try{render();}catch{}
      throw new Error("恢复后的界面渲染失败，已回滚到导入前状态："+renderError.message);
    }
    // Ownership transfers only after render succeeds; old bitmaps/URLs are now safe to release.
    for(const [,layer] of previousLayers){revoke(layer);layer.bitmap.close?.();}
    for(const bone of BONES)invalidateMaskEditorState(bone);
    staged.clear();
    note("ZIP 备份恢复完成：35 层 PNG 已解码，骨骼顺序与 Pivot 已恢复；Pivot 仍需视觉验收。");
  }catch(error){for(const layer of staged.values()){revoke(layer);layer.bitmap.close?.();}throw error;}
}
async function buildEntries(){
  // Freeze both binary Blob references and all metadata before the first asynchronous read.
  const snapshotOrder=[...order],snapshotLayers=snapshotOrder.map((bone,zIndex)=>{
    const layer=layers.get(bone);
    return{bone,zIndex,blob:layer?.blob??null,pivotX:layer?.pivotX??null,pivotY:layer?.pivotY??null,pivotReviewed:layer?.pivotReviewed===true,visible:layer?layer.visible:false,opacity:layer?layer.opacity:1,available:!!layer};
  });
  const allReviewed=snapshotLayers.length===35&&snapshotLayers.every(item=>item.available&&item.pivotReviewed===true);
  const snapshotStatus=layers.size===35?(allReviewed?"all-images-present-pivots-reviewed":"all-images-present-pivots-unverified"):"incomplete-draft";
  const entries=[];
  for(const item of snapshotLayers)if(item.blob)entries.push({name:"assets/portrait-layers/"+item.bone+".png",data:new Uint8Array(await item.blob.arrayBuffer())});
  const draft={canvas:{width:WIDTH,height:HEIGHT},status:snapshotStatus,layers:snapshotLayers.map(item=>({bone:item.bone,src:`./assets/portrait-layers/${item.bone}.png`,width:WIDTH,height:HEIGHT,zIndex:item.zIndex,pivotX:item.pivotX,pivotY:item.pivotY,visible:item.visible,opacity:item.opacity,available:item.available,pivotReviewed:item.pivotReviewed}))};
  entries.push({name:"portrait-layers.draft.json",data:encoderBytes(JSON.stringify(draft,null,2))});
  return entries;
}
const encoderBytes=value=>new TextEncoder().encode(value);
$("layer-files").addEventListener("change",event=>importFiles([...event.target.files]));
$("import-zip").addEventListener("change",event=>{const file=event.target.files?.[0];importZipBackup(file).catch(error=>note("ZIP 导入失败："+error.message,true)).finally(()=>{event.target.value="";});});
$("load-mask-source").addEventListener("click",loadMaskForSelected);
$("mask-erase").addEventListener("click",()=>setMaskMode("erase"));
$("mask-restore").addEventListener("click",()=>setMaskMode("restore"));
$("mask-brush-size").addEventListener("input",event=>$("mask-brush-value").textContent=event.target.value+" px");
$("mask-save").addEventListener("click",()=>saveMaskDraft().catch(error=>note("遮罩保存失败："+error.message,true)));
maskPreview.addEventListener("pointerdown",event=>{if(!maskDraft)return;event.preventDefault();maskPreview.setPointerCapture(event.pointerId);if(maskPanMode||event.button===1){maskPanning=true;maskPanStart={x:maskPanX,y:maskPanY,clientX:event.clientX,clientY:event.clientY};return;}maskPainting=true;maskStrokeBone=selected;maskStrokeDraft=maskDraft;maskStrokeBefore=maskPreviewCtx.getImageData(0,0,WIDTH,HEIGHT);paintMask(event);});
maskPreview.addEventListener("pointermove",paintMask);
maskPreview.addEventListener("pointerup",()=>{if(maskPainting&&maskStrokeBefore&&maskStrokeBone&&maskStrokeDraft&&maskDrafts.get(maskStrokeBone)===maskStrokeDraft){const undo=historyFor(maskHistory,maskStrokeBone);undo.push(maskStrokeBefore);if(undo.length>HISTORY_LIMIT)undo.shift();historyFor(maskRedo,maskStrokeBone).length=0;persistMaskDraft(maskStrokeBone,maskStrokeDraft).then(()=>{if(selected===maskStrokeBone)note("草稿已自动保存到本机浏览器。");}).catch(error=>{if(selected===maskStrokeBone)note("自动保存失败："+error.message,true);});}maskPainting=false;maskPanning=false;maskPanStart=null;maskStrokeBefore=null;maskStrokeBone=null;maskStrokeDraft=null;updateHistoryButtons();});
maskPreview.addEventListener("pointercancel",()=>{if(maskPainting&&maskStrokeBefore&&maskStrokeBone&&maskStrokeDraft&&maskDrafts.get(maskStrokeBone)===maskStrokeDraft){maskStrokeDraft.getContext("2d").putImageData(maskStrokeBefore,0,0);if(selected===maskStrokeBone&&maskDraft===maskStrokeDraft)renderMaskPreview();}maskPainting=false;maskPanning=false;maskPanStart=null;maskStrokeBefore=null;maskStrokeBone=null;maskStrokeDraft=null;updateHistoryButtons();});
function restoreHistory(source,target){if(!maskDraft||!selected)return;const from=historyFor(source,selected),to=historyFor(target,selected);if(!from.length)return;const draftCtx=maskDraft.getContext("2d");to.push(draftCtx.getImageData(0,0,WIDTH,HEIGHT));const snapshot=from.pop();draftCtx.putImageData(snapshot,0,0);renderMaskPreview();persistMaskDraft(selected,maskDraft).then(()=>note("撤销/重做结果已自动保存。")).catch(error=>note("自动保存失败："+error.message,true));}
function setZoom(value){maskZoom=Math.max(1,Math.min(4,value));if(maskZoom===1){maskPanX=0;maskPanY=0;}applyMaskView();}
$("mask-undo").addEventListener("click",()=>restoreHistory(maskHistory,maskRedo));
$("mask-redo").addEventListener("click",()=>restoreHistory(maskRedo,maskHistory));
$("mask-pan").addEventListener("click",()=>{maskPanMode=!maskPanMode;$("mask-pan").setAttribute("aria-pressed",String(maskPanMode));maskPreview.style.cursor=maskPanMode?"grab":"crosshair";});
$("mask-zoom-in").addEventListener("click",()=>setZoom(maskZoom+.25));
$("mask-zoom-out").addEventListener("click",()=>setZoom(maskZoom-.25));
$("mask-zoom-reset").addEventListener("click",()=>setZoom(1));
document.querySelectorAll("[data-mask-background]").forEach(button=>button.addEventListener("click",()=>setMaskBackground(button.dataset.maskBackground)));
setMaskBackground("checker");
$("show-master").addEventListener("change",async()=>{if(!master){try{await ensureMasterLoaded();}catch(error){note("无法载入主立绘参考图："+error.message,true);}}render();});
const reviewLabel=document.createElement("label");reviewLabel.className="pivot-review-label";reviewLabel.innerHTML='<input id="pivot-reviewed" type="checkbox" disabled> Pivot 已人工复核（仅记录人工检查）';$("pivot-y").closest(".pivot-grid").after(reviewLabel);$("pivot-reviewed").addEventListener("change",event=>{const layer=layers.get(selected);if(!layer)return;layer.pivotReviewed=event.target.checked===true;render();});
$("layer-opacity").addEventListener("input",event=>{const l=layers.get(selected);if(!l)return;l.opacity=Number(event.target.value)/100;$("opacity-value").textContent=event.target.value+"%";render();});
$("pivot-x").addEventListener("change",event=>{const l=layers.get(selected);if(!l)return;l.pivotX=Math.max(0,Math.min(1253,Number(event.target.value)||0));l.pivotReviewed=false;event.target.value=l.pivotX;render();});
$("pivot-y").addEventListener("change",event=>{const l=layers.get(selected);if(!l)return;l.pivotY=Math.max(0,Math.min(1253,Number(event.target.value)||0));l.pivotReviewed=false;event.target.value=l.pivotY;render();});
$("move-up").addEventListener("click",()=>move(-1));$("move-down").addEventListener("click",()=>move(1));
function move(delta){const i=order.indexOf(selected),j=i+delta;if(j<0||j>=order.length)return;[order[i],order[j]]=[order[j],order[i]];render();}
$("remove-layer").addEventListener("click",()=>{const bone=selected,l=layers.get(bone);if(!l)return;layerQaRequestVersion++;activeLayerQaRequest=null;layerEpochs.set(bone,(layerEpochs.get(bone)||0)+1);maskLayerSaveVersions.set(bone,(maskLayerSaveVersions.get(bone)||0)+1);revoke(l);l.bitmap.close?.();layers.delete(bone);maskDrafts.delete(bone);maskHistory.delete(bone);maskRedo.delete(bone);if(selected===bone){maskDraft=null;$("mask-save").disabled=true;maskLoadVersion++;}removeSavedMaskDraft(bone).then(()=>{if(selected===bone)note("已移除 "+bone+"，其本机遮罩草稿也已清理。");}).catch(error=>note("已移除图层，但清理本机草稿失败："+error.message,true));note("已移除 "+bone);render();});
async function exportComposite(){
  // Freeze all mutable editor state before the first asynchronous bitmap decode.
  const snapshot=order.map(bone=>{
    const layer=layers.get(bone);
    return layer?{bone,blob:layer.blob,visible:!!layer.visible,opacity:layer.opacity}:null;
  }).filter(entry=>entry?.visible);
  const output=document.createElement("canvas");output.width=WIDTH;output.height=HEIGHT;
  const outputContext=output.getContext("2d",{alpha:true});
  for(const entry of snapshot){
    const fullSize=await createImageBitmap(entry.blob);
    try{outputContext.globalAlpha=entry.opacity;outputContext.drawImage(fullSize,0,0,WIDTH,HEIGHT);}
    finally{fullSize.close?.();}
  }
  const blob=await new Promise(resolve=>output.toBlob(resolve,"image/png"));
  if(!blob)throw new Error("浏览器无法编码合成 PNG");
  download(blob,"dragon-portrait-composite.png");
}
$("export-composite").addEventListener("click",()=>exportComposite().catch(error=>note("合成 PNG 导出失败："+error.message,true)));
$("export-selected-layer").addEventListener("click",()=>{const layer=layers.get(selected);if(!layer){note("请先选择已导入或已保存的骨骼图层。",true);return;}download(layer.blob,selected+".png");note("已导出 "+selected+".png（保留原始 1254 × 1254 PNG 字节）。");});
async function inspectSelectedLayer(){
  const requestToken={};activeLayerQaRequest=requestToken;
  const requestVersion=++layerQaRequestVersion,bone=selected,layer=layers.get(bone),epoch=layerEpochs.get(bone)||0;
  if(!layer){note("请先选择一个已导入的骨骼图层。",true);return;}
  const bitmap=await createImageBitmap(layer.blob);
  try{
    // A removed or replaced layer must not publish stale QA results after async decode.
    if(activeLayerQaRequest!==requestToken||requestVersion!==layerQaRequestVersion||selected!==bone||layers.get(bone)!==layer||(layerEpochs.get(bone)||0)!==epoch)return;
    const sample=document.createElement("canvas");sample.width=WIDTH;sample.height=HEIGHT;
    const sampleContext=sample.getContext("2d",{willReadFrequently:true});
    sampleContext.drawImage(bitmap,0,0,WIDTH,HEIGHT);
    const pixels=sampleContext.getImageData(0,0,WIDTH,HEIGHT).data;
    let transparent=0,partial=0,opaque=0,minX=WIDTH,minY=HEIGHT,maxX=-1,maxY=-1;
    for(let i=0;i<pixels.length;i+=4){
      const alpha=pixels[i+3],pixel=i/4,x=pixel%WIDTH,y=Math.floor(pixel/WIDTH);
      if(alpha===0)transparent++;
      else{
        if(alpha===255)opaque++;else partial++;
        if(x<minX)minX=x;if(y<minY)minY=y;if(x>maxX)maxX=x;if(y>maxY)maxY=y;
      }
    }
    const total=WIDTH*HEIGHT,bounds=maxX<0?"无非透明像素":`${minX},${minY} — ${maxX},${maxY}`;
    const verdict=opaque+partial===0?"警告：空图层":transparent===0?"提示：整张画布完全不透明":partial>0?"检测到半透明像素（可能包含抗锯齿边缘）":"存在透明区，未检测到半透明像素";
    $("layer-qa-result").textContent=`${bone}：${verdict}。透明 ${transparent.toLocaleString()}（${(transparent/total*100).toFixed(2)}%），半透明 ${partial.toLocaleString()}，不透明 ${opaque.toLocaleString()}；非透明边界：${bounds}。`;
    note("像素检查完成。此结果仅为技术诊断，不代表图层美术验收或 Pivot 已通过。");
  }finally{bitmap.close?.();}
}
$("inspect-selected-layer").addEventListener("click",()=>inspectSelectedLayer().catch(error=>note("像素检查失败："+error.message,true)));

async function inspectAllLayers(){
  const snapshot=order.map(bone=>{
    const layer=layers.get(bone);
    return layer?{bone,layer,blob:layer.blob,epoch:layerEpochs.get(bone)||0}:null;
  }).filter(Boolean);
  if(!snapshot.length){note("请先导入至少一个骨骼图层。",true);return;}
  const isCurrent=()=>!editorClosing&&snapshot.every(entry=>
    layers.get(entry.bone)===entry.layer&&(layerEpochs.get(entry.bone)||0)===entry.epoch
  );
  const results=[],scratch=document.createElement("canvas");
  scratch.width=WIDTH;scratch.height=HEIGHT;
  const sampleContext=scratch.getContext("2d",{willReadFrequently:true});
  $("inspect-all-layers").disabled=true;
  try{
    for(let index=0;index<snapshot.length;index++){
      const entry=snapshot[index];
      const bitmap=await createImageBitmap(entry.blob);
      try{
        if(!isCurrent())throw new Error("BATCH_QA_STALE");
        sampleContext.clearRect(0,0,WIDTH,HEIGHT);
        sampleContext.drawImage(bitmap,0,0,WIDTH,HEIGHT);
        const pixels=sampleContext.getImageData(0,0,WIDTH,HEIGHT).data;
        let transparent=0,partial=0,opaque=0;
        for(let i=3;i<pixels.length;i+=4){
          const alpha=pixels[i];
          if(alpha===0)transparent++;
          else if(alpha===255)opaque++;
          else partial++;
        }
        let bounds="空";
        if(opaque+partial>0){
          if(transparent===0)bounds=`0,0 — ${WIDTH-1},${HEIGHT-1}`;
          else{
            let minX=WIDTH,minY=HEIGHT,maxX=-1,maxY=-1;
            for(let i=3;i<pixels.length;i+=4){
              if(pixels[i]===0)continue;
              const pixel=(i-3)>>2,x=pixel%WIDTH,y=(pixel/WIDTH)|0;
              if(x<minX)minX=x;if(y<minY)minY=y;if(x>maxX)maxX=x;if(y>maxY)maxY=y;
            }
            bounds=`${minX},${minY} — ${maxX},${maxY}`;
          }
        }
        const verdict=opaque+partial===0?"空图层":transparent===0?"整画布不透明":partial>0?"含半透明像素":"存在透明区";
        results.push({bone:entry.bone,verdict,bounds,transparent,partial,opaque});
      }finally{bitmap.close?.();}
      note(`批量像素检查中：${index+1}/${snapshot.length} 层。`);
      await new Promise(resolve=>setTimeout(resolve,0));
      if(!isCurrent())throw new Error("BATCH_QA_STALE");
    }
    if(!isCurrent())throw new Error("BATCH_QA_STALE");
    const empty=results.filter(item=>item.verdict==="空图层").length;
    const solid=results.filter(item=>item.verdict==="整画布不透明").length;
    const partial=results.filter(item=>item.partial>0).length;
    $("batch-qa-result").textContent=
      `已检查 ${results.length} 层：空图层 ${empty}，整画布不透明 ${solid}，含半透明像素 ${partial}。\n`+
      results.map(item=>`${item.bone}：${item.verdict}；非透明边界 ${item.bounds}；透明 ${item.transparent.toLocaleString()}，半透明 ${item.partial.toLocaleString()}，不透明 ${item.opaque.toLocaleString()}`).join("\n");
    note(`批量像素检查完成：已检查 ${results.length} 层。此报告仅为技术诊断，不代表美术验收或 Pivot 通过。`);
  }catch(error){
    if(error.message==="BATCH_QA_STALE")note("批量检查已取消：图层在检查期间发生变化，未发布不完整报告。",true);
    else note("批量像素检查失败："+error.message,true);
  }finally{
    scratch.width=0;scratch.height=0;
    $("inspect-all-layers").disabled=false;
  }
}
$("inspect-all-layers").addEventListener("click",()=>inspectAllLayers());


$("export-zip").addEventListener("click",async()=>{try{download(zipStore(await buildEntries()),"dragon-portrait-layers-draft.zip");note("ZIP 已生成：保留导入 PNG 原始字节，并附带草稿清单。");}catch(error){note("ZIP 导出失败："+error.message,true);}});
$("export-manifest").addEventListener("click",()=>{const snapshot=order.map((bone,zIndex)=>{const layer=layers.get(bone);return{bone,src:`./assets/portrait-layers/${bone}.png`,width:WIDTH,height:HEIGHT,zIndex,pivotX:layer?.pivotX??null,pivotY:layer?.pivotY??null,pivotReviewed:layer?.pivotReviewed===true,available:!!layer};});const allReviewed=snapshot.length===35&&snapshot.every(layer=>layer.available&&layer.pivotReviewed===true);const manifest={canvas:{width:WIDTH,height:HEIGHT},status:snapshot.length===35&&snapshot.every(layer=>layer.available)?(allReviewed?"all-images-present-pivots-reviewed":"all-images-present-pivots-unverified"):"incomplete-draft",layers:snapshot};download(new Blob([JSON.stringify(manifest,null,2)],{type:"application/json"}),"portrait-layers.json");note(allReviewed?"已导出 35 层清单；35/35 Pivot 均已人工标记复核（不代表素材质量验收）。":"已导出 35 层清单。注意：Pivot 尚未全部人工复核，不可视为正式绑定数据。");});
window.addEventListener("beforeunload",()=>{editorClosing=true;masterLoadController?.abort();masterLoadController=null;for(const layer of layers.values()){revoke(layer);layer.bitmap.close?.();}master?.close?.();master=null;});
render();
