import { CharacterAnimationController } from "./animation.js";
import { ROUND_SECONDS, POINTS_PER_TAP, createRound, applyRoundTap, getRoundSecondsLeft } from "./round-rules.js";
import { bindMultiTouchTap } from "./multi-touch.js";
import { REWARDS, getUnlockedRewards, getNextReward, getProgress } from "./rewards.js";
import { readTotalScore } from "./score-store.js";
import { readCollection, toggleCollectionItem, COLLECTION_STORAGE_KEY } from "./collection-store.js";
import { incrementStoredScore, toggleStoredCollection, invalidateStoredFallback, invalidateAllStoredFallbacks, SCORE_STORAGE_KEY } from "./storage-coordination.js";
const STORAGE_KEY=SCORE_STORAGE_KEY;
const $=id=>document.getElementById(id);
const ui={roundScore:$("round-score"),timer:$("timer"),totalScore:$("total-score"),progressFill:$("progress-fill"),progressTrack:$("progress-track"),rewardList:$("reward-list"),start:$("start-button"),tap:$("squish-button"),hint:$("tap-hint"),character:$("character"),toast:$("toast"),assetNotice:$("asset-notice"),dialog:$("reward-dialog"),dialogTitle:$("reward-dialog-title"),dialogDescription:$("reward-dialog-description"),dialogStatus:$("reward-dialog-status"),dialogArtwork:$("reward-dialog-artwork"),dialogEmblem:$("reward-dialog-emblem"),collectionAction:$("reward-collection-action")};
const animation=new CharacterAnimationController(ui.character);
import("./portrait-layer-loader.js").then(({loadPortraitLayers})=>loadPortraitLayers({root:ui.character,controller:animation})).catch(()=>{});
const stage=$("character-stage");
function showTapPoints(){const mark=document.createElement("span");mark.className="tap-points";mark.textContent="+2";mark.setAttribute("aria-hidden","true");const spread=(Math.random()-.5)*54;mark.style.setProperty("--tap-spread",`${spread}px`);stage.append(mark);mark.addEventListener("animationend",()=>mark.remove(),{once:true});}
// Every visible vector part is a sibling layer positioned at its skeleton bind
// point. This keeps world-space bone transforms from being applied twice.
ui.character.querySelectorAll("[data-bone]").forEach((element)=>{
  animation.registerBone(element.dataset.bone,element);
});
let storage=null;
try{storage=window.localStorage}catch{}
let roundScore=0,totalScore=loadTotalScore(),secondsLeft=ROUND_SECONDS,timerId=null,deadline=0,running=false,toastId=null,pendingTapCount=0,finishAfterPendingTaps=false;
let lastUnlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));
let collection=readCollection(storage);
function loadTotalScore(){return readTotalScore(storage,STORAGE_KEY)}
const storageLocks=typeof navigator!=="undefined"?navigator.locks:null;
function showToast(message){ui.toast.textContent=message;ui.toast.classList.add("show");clearTimeout(toastId);toastId=setTimeout(()=>ui.toast.classList.remove("show"),2400)}
function openRewardDetails(id){
  const reward=REWARDS.find(item=>item.id===id);
  if(!reward)return;
  const unlocked=totalScore>=reward.threshold;
  const isMessageReward=id==="encourage";
  ui.dialogTitle.textContent=reward.title;
  ui.dialogDescription.textContent=reward.detail;
  ui.collectionAction.hidden=!unlocked;
  ui.collectionAction.textContent=collection.includes(id)?"♥ 已收藏奖励资格":"♡ 收藏奖励资格";
  ui.collectionAction.dataset.rewardId=id;
  ui.dialogStatus.textContent=unlocked?"已解锁资格":"尚未解锁 · 需要 "+reward.threshold.toLocaleString()+" 分";
  ui.dialogEmblem.textContent=id==="encourage"?"✧":id==="standard"?"♡":"✦";
  ui.dialogArtwork.classList.toggle("is-locked",!unlocked);
  ui.dialogArtwork.classList.toggle("is-message-reward",isMessageReward);
  ui.dialogArtwork.querySelector("img")?.remove();
  if(unlocked&&reward.asset){
    const art=document.createElement("img");
    art.className="reward-art-image";
    art.alt=reward.title+"奖励插画";
    art.loading="lazy";
    art.src=reward.asset;
    art.addEventListener("error",()=>{
      art.remove();
      ui.dialogArtwork.querySelector("strong").textContent="插画暂时无法加载";
      ui.dialogArtwork.querySelector("small").textContent="请检查网络后重新打开此奖励。";
    },{once:true});
    ui.dialogArtwork.prepend(art);
  }
  if(isMessageReward){
    ui.dialogArtwork.querySelector("strong").textContent=unlocked?"第一阶段达成！":"完成 500 分即可领取";
    ui.dialogArtwork.querySelector("small").textContent=unlocked
      ?"你已经坚持完成第一阶段。继续保持节奏，下一站是 1000 分的普通版龙娘！"
      :"还差 "+Math.max(0,reward.threshold-totalScore).toLocaleString()+" 分。每次点击 +2 分，继续加油！";
  }else{
    ui.dialogArtwork.querySelector("strong").textContent=unlocked?(reward.asset?"奖励插画":"高清正式插画制作中"):"达到分数后解锁奖励资格";
    ui.dialogArtwork.querySelector("small").textContent=unlocked
      ?"解锁资格已保存在本设备。正式高清插画完成后，会在这里开放查看与收藏。"
      :"还差 "+Math.max(0,reward.threshold-totalScore).toLocaleString()+" 分。正式插画完成前不会用低清素材冒充最终奖励。";
  }
  if(typeof ui.dialog.showModal==="function")ui.dialog.showModal();
  else showToast(reward.title+"："+(unlocked?"已解锁资格":"尚未解锁"));
}
function renderRewards(){const unlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));ui.totalScore.innerHTML=`${totalScore.toLocaleString()} <small>PTS</small>`;const progress=getProgress(totalScore);ui.progressFill.style.width=`${progress}%`;ui.progressTrack?.setAttribute("aria-valuenow",String(Math.round(progress)));ui.rewardList.querySelectorAll("[data-reward]").forEach(item=>{const yes=unlocked.has(item.dataset.reward);item.classList.toggle("unlocked",yes);item.querySelector(".reward-state").textContent=yes?"已解锁资格":"未解锁";item.setAttribute("aria-label",item.querySelector("strong").textContent+"，"+(yes?"已解锁，点击查看详情":"未解锁，点击查看详情"))});const next=getNextReward(totalScore);ui.assetNotice.textContent=next?`距离「${next.title}」还差 ${Math.max(0,next.threshold-totalScore)} 分。解锁后可领取资格，高清正式插画仍在制作中。`:"全部奖励资格已解锁！高清正式插画正在制作，完成后会在这里开放收藏。"}
function render(){ui.roundScore.textContent=String(roundScore).padStart(3,"0");ui.timer.innerHTML=`${secondsLeft}<span>s</span>`;renderRewards()}
// Keep progress consistent when the same game is open in another tab.
// A removal (newValue null) or a full clear (key null) must also drop the
// dirty in-memory fallback for the affected key(s): when the key was
// absent before a failed write, the raw value stays null across the
// clear, so storage-coordination cannot detect it by comparing raw
// values. Unrelated keys leave both fallbacks untouched.
window.addEventListener("storage",event=>{
  if(event.storageArea&&storage&&event.storageArea!==storage)return;
  if(event.key===null)invalidateAllStoredFallbacks(storage);
  else if(event.newValue===null&&(event.key===STORAGE_KEY||event.key===COLLECTION_STORAGE_KEY))invalidateStoredFallback(storage,event.key);
  if(event.key===STORAGE_KEY||event.key===null){totalScore=loadTotalScore();lastUnlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));render();showToast("积分进度已同步");}
  if(event.key===COLLECTION_STORAGE_KEY||event.key===null){collection=readCollection(storage);if(ui.dialog.open&&!ui.collectionAction.hidden){const id=ui.collectionAction.dataset.rewardId;ui.collectionAction.textContent=collection.includes(id)?"♥ 已收藏奖励资格":"♡ 收藏奖励资格";}}
});
function updateClock(){if(!running)return;secondsLeft=getRoundSecondsLeft(deadline,Date.now());render();if(secondsLeft<=0)finishRound()}
function startRound(){if(running)return;roundScore=0;const round=createRound(Date.now());deadline=round.deadline;secondsLeft=ROUND_SECONDS;running=true;ui.tap.disabled=false;ui.start.disabled=true;ui.start.textContent="挑战进行中…";ui.hint.textContent="捏一下 +2 分！";animation.reset();render();clearInterval(timerId);timerId=setInterval(updateClock,200)}
async function tapCharacter(){if(!running||secondsLeft<=0)return;if(Date.now()>=deadline){finishRound();return}const tap=applyRoundTap({score:roundScore,deadline},Date.now());if(!tap.accepted){finishRound();return}roundScore=tap.round.score;pendingTapCount++;const previousTotalScore=totalScore;totalScore=Math.min(Number.MAX_SAFE_INTEGER,totalScore+POINTS_PER_TAP);render();try{const result=await incrementStoredScore({locks:storageLocks,storage,currentScore:()=>previousTotalScore,points:POINTS_PER_TAP,key:STORAGE_KEY});totalScore=result.value;if(!result.persisted)showToast("浏览器无法完整保存进度，请勿清理网页数据");showTapPoints();animation.play("tap");if(navigator.vibrate)navigator.vibrate(12);const newly=getUnlockedRewards(totalScore).filter(item=>!lastUnlocked.has(item.id));newly.forEach(item=>lastUnlocked.add(item.id));if(newly.length){showToast(`达成 ${newly.map(x=>x.threshold).join(" / ")} 分！「${newly.map(x=>x.title).join("、")}」已解锁`);animation.play("win")}render()}finally{pendingTapCount--;if(pendingTapCount===0&&finishAfterPendingTaps)completeRound()}}
function finishRound(){if(!running)return;running=false;clearInterval(timerId);timerId=null;secondsLeft=0;ui.tap.disabled=true;if(pendingTapCount>0){finishAfterPendingTaps=true;ui.hint.textContent="正在保存本回合最后的点击…";return}completeRound()}
function completeRound(){finishAfterPendingTaps=false;ui.tap.disabled=true;ui.start.disabled=false;ui.start.textContent="再来一局 · 30 秒";ui.hint.textContent="本回合结束，休息一下吧";animation.play("idle");showToast(`本回合获得 ${roundScore} 分，累计 ${totalScore} 分`);render()}
ui.start.addEventListener("click",startRound);bindMultiTouchTap(ui.tap,tapCharacter);
ui.rewardList.addEventListener("click",event=>{const card=event.target.closest("[data-reward]");if(card)openRewardDetails(card.dataset.reward)});
ui.rewardList.querySelectorAll("[data-reward]").forEach(card=>{card.tabIndex=0;card.setAttribute("role","button");card.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();openRewardDetails(card.dataset.reward)}})});
ui.collectionAction.addEventListener("click",async()=>{
  const id=ui.collectionAction.dataset.rewardId;
  const reward=REWARDS.find(item=>item.id===id);
  if(!reward||totalScore<reward.threshold)return;
  const previousCollection=collection;
  collection=toggleCollectionItem(collection,id);
  ui.collectionAction.textContent=collection.includes(id)?"♥ 已收藏奖励资格":"♡ 收藏奖励资格";
  const result=await toggleStoredCollection({locks:storageLocks,storage,currentCollection:()=>previousCollection,id});
  collection=result.value;
  if(!result.persisted)showToast("收藏暂未能保存，请检查浏览器存储权限");
  ui.collectionAction.textContent=collection.includes(id)?"♥ 已收藏奖励资格":"♡ 收藏奖励资格";
  if(result.persisted)showToast(collection.includes(id)?"已加入本机收藏":"已取消收藏");
});
$("reward-dialog-close").addEventListener("click",()=>ui.dialog.close());$("reward-dialog-action").addEventListener("click",()=>ui.dialog.close());ui.dialog.addEventListener("click",event=>{if(event.target===ui.dialog)ui.dialog.close()});
if("serviceWorker"in navigator&&(location.protocol==="https:"||location.hostname==="localhost"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}),{once:true});
render();
