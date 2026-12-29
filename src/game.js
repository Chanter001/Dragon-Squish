import { CharacterAnimationController } from "./animation.js";
import { ROUND_SECONDS, POINTS_PER_TAP, createRound, applyRoundTap, getRoundSecondsLeft } from "./round-rules.js";
import { bindMultiTouchTap } from "./multi-touch.js";
import { REWARDS, getUnlockedRewards, getNextReward, getProgressDetails, resolveRewardAsset } from "./rewards.js?v=20261229-reward-refresh";
import { readTotalScore, parseTotalScore, saveTotalScore as persistTotalScore } from "./score-store.js";
import { readBestRoundScore, saveBestRoundScore } from "./best-round-store.js";
import { readCollection, tryReadCollection, saveCollection, toggleCollectionItem, COLLECTION_STORAGE_KEY } from "./collection-store.js";
import { createSaveBackup, parseSaveBackup, mergeSaveBackup, restoreSaveData, probeStoragePersistence } from "./save-data.js";
const STORAGE_KEY="dragon-squish-total-v1";
const BEST_ROUND_STORAGE_KEY="dragon-squish-best-round-v1";
const $=id=>document.getElementById(id);
const ui={roundScore:$("round-score"),timer:$("timer"),totalScore:$("total-score"),progressFill:$("progress-fill"),progressTrack:$("progress-track"),rewardList:$("reward-list"),collectionList:$("saved-collection-list"),collectionCount:$("saved-collection-count"),progressCaption:$("progress-caption"),start:$("start-button"),tap:$("squish-button"),hint:$("tap-hint"),character:$("character"),toast:$("toast"),assetNotice:$("asset-notice"),dialog:$("reward-dialog"),dialogTitle:$("reward-dialog-title"),dialogDescription:$("reward-dialog-description"),dialogStatus:$("reward-dialog-status"),dialogArtwork:$("reward-dialog-artwork"),dialogEmblem:$("reward-dialog-emblem"),collectionAction:$("reward-collection-action"),resultDialog:$("round-result-dialog"),resultScore:$("round-result-score"),resultBest:$("round-result-best"),resultTotal:$("round-result-total"),resultMessage:$("round-result-message")};
const animation=new CharacterAnimationController(ui.character);
const comboIndicator=$("combo-indicator");
let comboCount=0,lastTapAt=0,comboTimerId=null;
function resetCombo(){clearTimeout(comboTimerId);comboTimerId=null;comboCount=0;lastTapAt=0;comboIndicator?.classList.remove("show","combo-hot","combo-fire");if(comboIndicator)comboIndicator.textContent="";}
function updateCombo(now){comboCount=now-lastTapAt<=1100?comboCount+1:1;lastTapAt=now;clearTimeout(comboTimerId);if(comboCount>=3&&comboIndicator){const tier=comboCount>=10?"combo-fire":comboCount>=5?"combo-hot":"";comboIndicator.textContent=`${comboCount>=10?"火热连击":comboCount>=5?"连击升温":"连击"} ×${comboCount}`;comboIndicator.classList.add("show");comboIndicator.classList.toggle("combo-hot",tier==="combo-hot"||tier==="combo-fire");comboIndicator.classList.toggle("combo-fire",tier==="combo-fire");}else if(comboIndicator){comboIndicator.classList.remove("show","combo-hot","combo-fire");comboIndicator.textContent="";}comboTimerId=setTimeout(resetCombo,1100);}
const stage=$("character-stage");
function showTapPoints(){const mark=document.createElement("span");mark.className="tap-points";mark.textContent="+2";mark.setAttribute("aria-hidden","true");const spread=(Math.random()-.5)*54;mark.style.setProperty("--tap-spread",`${spread}px`);stage.append(mark);mark.addEventListener("animationend",()=>mark.remove(),{once:true});}
// Every visible vector part is a sibling layer positioned at its skeleton bind
// point. This keeps world-space bone transforms from being applied twice.
ui.character.querySelectorAll("[data-bone]").forEach((element)=>{
  animation.registerBone(element.dataset.bone,element);
});
import("./portrait-layer-loader.js?v=20261230-rig-fallback").then(({loadPortraitLayers})=>loadPortraitLayers({root:ui.character,controller:animation})).catch(()=>null).finally(()=>animation.startIdleLoop());
let storage=null;
try{storage=window.localStorage}catch{}
let roundScore=0,totalScore=loadTotalScore(),bestRoundScore=readBestRoundScore(storage),secondsLeft=ROUND_SECONDS,timerId=null,deadline=0,running=false,toastId=null;
let lastUnlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));
let collection=readCollection(storage);
// Readable is not persistable: probe each field separately with a
// non-destructive namespaced write+read-back+cleanup (see save-data.js).
function storagePersistenceAvailable(key){return probeStoragePersistence(storage,key).available}
let scorePersistenceAvailable=storagePersistenceAvailable(STORAGE_KEY),bestRoundPersistenceAvailable=storagePersistenceAvailable(BEST_ROUND_STORAGE_KEY),collectionPersistenceAvailable=storagePersistenceAvailable(COLLECTION_STORAGE_KEY);
function loadTotalScore(){return readTotalScore(storage,STORAGE_KEY)}
function saveTotalScore(){const result=persistTotalScore(storage,totalScore,STORAGE_KEY);if(!result.ok){scorePersistenceAvailable=false;return false;}totalScore=result.score;scorePersistenceAvailable=true;return true;}
function showToast(message){ui.toast.textContent=message;ui.toast.classList.add("show");clearTimeout(toastId);toastId=setTimeout(()=>ui.toast.classList.remove("show"),2400)}
function openRewardDetails(id){
  const reward=REWARDS.find(item=>item.id===id);
  if(!reward)return;
  const unlocked=totalScore>=reward.threshold;
  const isMessageReward=id==="encourage";
  ui.dialogTitle.textContent=reward.title;
  ui.dialogDescription.textContent=reward.detail;
  ui.collectionAction.hidden=!(unlocked&&collectionPersistenceAvailable);
  ui.collectionAction.textContent=collection.includes(id)?"♥ 已收藏奖励资格":"♡ 收藏奖励资格";
  ui.collectionAction.dataset.rewardId=id;
  ui.dialogStatus.textContent=unlocked?(scorePersistenceAvailable?"已解锁资格":"本次达成 · 进度未保存") : "尚未解锁 · 需要 "+reward.threshold.toLocaleString()+" 分";
  ui.dialogEmblem.textContent=id==="encourage"?"✧":id==="standard"?"♡":"✦";
  ui.dialogArtwork.classList.toggle("is-locked",!unlocked);
  ui.dialogArtwork.classList.toggle("is-message-reward",isMessageReward);
  ui.dialogArtwork.querySelector("img")?.remove();
  if(unlocked&&reward.asset){
    const art=document.createElement("img");
    art.className="reward-art-image";
    art.alt=reward.title+"奖励插画";
    art.loading="lazy";
    art.addEventListener("error",()=>{
      art.remove();
      ui.dialogArtwork.querySelector("strong").textContent="插画暂时无法加载";
      ui.dialogArtwork.querySelector("small").textContent="请检查网络后重新打开此奖励。";
    },{once:true});
    ui.dialogArtwork.prepend(art);
    resolveRewardAsset(reward).then(src=>{
      if(src&&art.isConnected)art.src=src;
      else if(art.isConnected)art.dispatchEvent(new Event("error"));
    });
  }
  if(isMessageReward){
    ui.dialogArtwork.querySelector("strong").textContent=unlocked?(scorePersistenceAvailable?"第一阶段达成！":"本次达成，进度未保存"):"完成 500 分即可领取";
    ui.dialogArtwork.querySelector("small").textContent=unlocked
      ?(scorePersistenceAvailable?"你已经坚持完成第一阶段。继续保持节奏，下一站是 1000 分的普通版龙娘！":"本次会话已达成，但浏览器未能保存进度；刷新后可能丢失。")
      :"还差 "+Math.max(0,reward.threshold-totalScore).toLocaleString()+" 分。每次点击 +2 分，继续加油！";
  }else{
    ui.dialogArtwork.querySelector("strong").textContent=unlocked?(scorePersistenceAvailable?(reward.asset?"奖励插画":"高清正式插画制作中"):"本次达成，进度未保存") : "达到分数后解锁正式插画";
    ui.dialogArtwork.querySelector("small").textContent=unlocked
      ?(scorePersistenceAvailable?"解锁进度已保存在本设备，正式插画可在上方查看，也能加入收藏。":"本次会话已达成，但浏览器未能保存进度；刷新后可能丢失。")
      :"还差 "+Math.max(0,reward.threshold-totalScore).toLocaleString()+" 分，达到后即可在这里查看正式插画。";
  }
  if(typeof ui.dialog.showModal==="function")ui.dialog.showModal();
  else showToast(reward.title+"："+(unlocked?"已解锁资格":"尚未解锁"));
}
function renderCollection(){
  if(!ui.collectionList||!ui.collectionCount)return;
  const saved=REWARDS.filter(reward=>collection.includes(reward.id));
  ui.collectionCount.textContent=`${saved.length} 项`;
  ui.collectionList.replaceChildren();
  if(!saved.length){
    const empty=document.createElement("p");
    empty.className="saved-collection-empty";
    empty.textContent="解锁并收藏奖励后，会显示在这里。";
    ui.collectionList.append(empty);
    return;
  }
  saved.forEach(reward=>{
    const card=document.createElement("button");
    card.type="button";
    card.className="saved-reward-card";
    card.dataset.savedReward=reward.id;
    const title=document.createElement("strong");
    title.textContent=reward.title;
    const detail=document.createElement("small");
    detail.textContent=reward.id==="encourage"?"阶段鼓励 · 已收藏":`达到 ${reward.threshold.toLocaleString()} 分 · 正式插画已解锁`;
    card.append(title,detail);
    ui.collectionList.append(card);
  });
}
function renderRewards(){const unlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));ui.totalScore.innerHTML=`${totalScore.toLocaleString()} <small>PTS</small>`;const progress=getProgressDetails(totalScore);ui.progressFill.style.width=`${progress.progress}%`;ui.progressTrack?.setAttribute("aria-valuenow",String(Math.round(progress.progress)));if(ui.progressCaption)ui.progressCaption.textContent=progress.nextReward?`下一奖励：${progress.nextReward.title} · 还差 ${progress.remainingPoints.toLocaleString()} 分（约 ${progress.tapsRemaining.toLocaleString()} 次点击）`:"全部奖励资格已解锁！";ui.rewardList.querySelectorAll("[data-reward]").forEach(item=>{const yes=unlocked.has(item.dataset.reward);const state=yes?(scorePersistenceAvailable?"已解锁资格":"本次达成 · 未保存"):"未解锁";item.classList.toggle("unlocked",yes);item.querySelector(".reward-state").textContent=state;item.setAttribute("aria-label",item.querySelector("strong").textContent+"，"+(yes?state+"，点击查看详情":"未解锁，点击查看详情"))});const next=getNextReward(totalScore);ui.assetNotice.textContent=!scorePersistenceAvailable?"浏览器当前无法保存进度；本次达成的奖励仅在当前会话有效，刷新后可能丢失。":next?`距离「${next.title}」还差 ${Math.max(0,next.threshold-totalScore)} 分。解锁后即可查看正式插画。`:"全部奖励已解锁！1000 / 1500 分正式插画可在奖励详情中查看与收藏。"}
function render(){ui.roundScore.textContent=String(roundScore).padStart(3,"0");ui.timer.innerHTML=`${secondsLeft}<span>s</span>`;const best=$("best-round-score");if(best)best.textContent=bestRoundScore.toLocaleString();renderRewards();renderCollection()}
// Best-effort progress sync when the same game is open in another tab.
// Storage events are notifications, not a lock: they do not make concurrent
// read-merge-write sequences atomic or guarantee global monotonicity.
window.addEventListener("storage",event=>{
  if(event.key===STORAGE_KEY||event.key===null){totalScore=event.key===null?0:Math.max(totalScore,parseTotalScore(event.newValue));scorePersistenceAvailable=storagePersistenceAvailable(STORAGE_KEY);lastUnlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));render();showToast("积分进度已同步");}
  if(event.key===BEST_ROUND_STORAGE_KEY||event.key===null){bestRoundScore=readBestRoundScore(storage);bestRoundPersistenceAvailable=storagePersistenceAvailable(BEST_ROUND_STORAGE_KEY);render();}
  if(event.key===COLLECTION_STORAGE_KEY||event.key===null){collection=readCollection(storage);collectionPersistenceAvailable=storagePersistenceAvailable(COLLECTION_STORAGE_KEY);renderCollection();if(ui.dialog.open&&!ui.collectionAction.hidden){const id=ui.collectionAction.dataset.rewardId;ui.collectionAction.textContent=collection.includes(id)?"♥ 已收藏奖励资格":"♡ 收藏奖励资格";}}
});
function updateClock(){if(!running)return;secondsLeft=getRoundSecondsLeft(deadline,Date.now());render();if(secondsLeft<=0)finishRound()}
function startRound(){if(running)return;resetCombo();roundScore=0;const round=createRound(Date.now());deadline=round.deadline;secondsLeft=ROUND_SECONDS;running=true;ui.tap.disabled=false;ui.start.disabled=true;ui.start.textContent="挑战进行中…";ui.hint.textContent="捏一下 +2 分！";animation.reset();animation.startIdleLoop();render();clearInterval(timerId);timerId=setInterval(updateClock,200)}
function tapCharacter(){if(!running||secondsLeft<=0)return;const now=Date.now();if(now>=deadline){finishRound();return}const tap=applyRoundTap({score:roundScore,deadline},now);if(!tap.accepted){finishRound();return}roundScore=tap.round.score;updateCombo(now);totalScore+=POINTS_PER_TAP;const scoreSaved=saveTotalScore();showTapPoints();animation.play("tap");if(navigator.vibrate)navigator.vibrate(12);const newly=getUnlockedRewards(totalScore).filter(item=>!lastUnlocked.has(item.id));newly.forEach(item=>lastUnlocked.add(item.id));if(newly.length){showToast(`达成 ${newly.map(x=>x.threshold).join(" / ")} 分！「${newly.map(x=>x.title).join("、")}」${scoreSaved?"已解锁":"本次达成，但进度未保存；刷新后可能丢失"}`);animation.play("win")}else if(!scoreSaved){showToast("浏览器无法保存进度，本次会话积分可能在刷新后丢失")}render()}
function finishRound(){if(!running)return;resetCombo();running=false;clearInterval(timerId);timerId=null;secondsLeft=0;const isNewBest=roundScore>bestRoundScore;if(isNewBest){bestRoundScore=roundScore;bestRoundPersistenceAvailable=saveBestRoundScore(storage,bestRoundScore);}ui.tap.disabled=true;ui.start.disabled=false;ui.start.textContent="再来一局 · 30 秒";ui.hint.textContent="本回合结束，休息一下吧";animation.play("idle");ui.resultScore.textContent=roundScore.toLocaleString();ui.resultBest.textContent=bestRoundScore.toLocaleString();ui.resultTotal.textContent=totalScore.toLocaleString();ui.resultMessage.textContent=isNewBest?(bestRoundPersistenceAvailable?"新纪录！这次表现太棒了。":"本局创造新纪录，但浏览器未能保存纪录；刷新后可能丢失。"):roundScore>0?(scorePersistenceAvailable?"本局结束，成绩已计入累计积分。":"本局成绩已计入当前会话，但进度未保存。") : "再试一次，下一局会更顺手。";render();if(typeof ui.resultDialog.showModal==="function")ui.resultDialog.showModal();else showToast(`本回合获得 ${roundScore} 分，累计 ${totalScore} 分${isNewBest?" · 新纪录！":""}`)}
ui.start.addEventListener("click",startRound);bindMultiTouchTap(ui.tap,tapCharacter);
ui.rewardList.addEventListener("click",event=>{const card=event.target.closest("[data-reward]");if(card)openRewardDetails(card.dataset.reward)});
ui.collectionList?.addEventListener("click",event=>{const card=event.target.closest("[data-saved-reward]");if(card)openRewardDetails(card.dataset.savedReward)});
ui.rewardList.querySelectorAll("[data-reward]").forEach(card=>{card.tabIndex=0;card.setAttribute("role","button");card.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();openRewardDetails(card.dataset.reward)}})});
ui.collectionAction.addEventListener("click",()=>{
  const id=ui.collectionAction.dataset.rewardId;
  const reward=REWARDS.find(item=>item.id===id);
  if(!reward||totalScore<reward.threshold||!collectionPersistenceAvailable)return;
  const previousCollection=collection;
  collection=toggleCollectionItem(collection,id);
  if(!saveCollection(storage,collection)){collectionPersistenceAvailable=false;showToast("收藏保存失败，请检查浏览器存储权限");const actual=tryReadCollection(storage);collection=actual.ok?actual.collection:previousCollection;renderCollection();ui.collectionAction.textContent=collection.includes(id)?"♥ 已收藏奖励资格":"♡ 收藏奖励资格";return;}
  collectionPersistenceAvailable=true;
  ui.collectionAction.textContent=collection.includes(id)?"♥ 已收藏奖励资格":"♡ 收藏奖励资格";
  renderCollection();
  showToast(collection.includes(id)?"已加入本机收藏":"已取消收藏");
});
$("export-save").addEventListener("click",()=>{
  const backup=createSaveBackup({totalScore,bestRoundScore,collection});
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;link.download="dragon-squish-save-"+new Date().toISOString().slice(0,10)+".json";
  document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
  showToast("进度备份已导出");
});
const importSaveInput=$("import-save-file");
$("import-save").addEventListener("click",()=>importSaveInput.click());
importSaveInput.addEventListener("change",async()=>{
  const file=importSaveInput.files?.[0];if(!file)return;
  try{
    if(file.size>1024*1024)throw new Error("备份文件过大，无法导入。");
    const parsed=parseSaveBackup(await file.text());
    if(!parsed.ok)throw new Error(parsed.error);
    const merged=mergeSaveBackup({totalScore,bestRoundScore,collection},parsed.backup);
    if(!storage)throw new Error("当前浏览器不允许访问本机存储。");
    const restored=restoreSaveData(storage,merged,{totalScore:STORAGE_KEY,bestRoundScore:BEST_ROUND_STORAGE_KEY,collection:COLLECTION_STORAGE_KEY});
    if(restored.state){totalScore=restored.state.totalScore;bestRoundScore=restored.state.bestRoundScore;collection=restored.state.collection;lastUnlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));}
    if(restored.persistence){if(restored.persistence.totalScore!==null)scorePersistenceAvailable=restored.persistence.totalScore;if(restored.persistence.bestRoundScore!==null)bestRoundPersistenceAvailable=restored.persistence.bestRoundScore;if(restored.persistence.collection!==null)collectionPersistenceAvailable=restored.persistence.collection;}
    if(!restored.ok){render();throw new Error(restored.error);}
    lastUnlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));
    render();showToast("备份恢复成功");
  }catch(error){showToast(error.message||"备份导入失败");}
  finally{importSaveInput.value="";}
});
$("reward-dialog-close").addEventListener("click",()=>ui.dialog.close());$("reward-dialog-action").addEventListener("click",()=>ui.dialog.close());ui.dialog.addEventListener("click",event=>{if(event.target===ui.dialog)ui.dialog.close()});$("round-result-close").addEventListener("click",()=>ui.resultDialog.close());$("round-result-restart").addEventListener("click",()=>{ui.resultDialog.close();startRound()});ui.resultDialog.addEventListener("click",event=>{if(event.target===ui.resultDialog)ui.resultDialog.close()});
if("serviceWorker"in navigator&&(location.protocol==="https:"||location.hostname==="localhost"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}),{once:true});
render();
