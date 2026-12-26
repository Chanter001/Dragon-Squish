import { CharacterAnimationController } from "./animation.js";
import { getUnlockedRewards, getNextReward, getProgress } from "./rewards.js";
const ROUND_SECONDS=30, POINTS_PER_TAP=2, STORAGE_KEY="dragon-squish-total-v1";
const $=id=>document.getElementById(id);
const ui={roundScore:$("round-score"),timer:$("timer"),totalScore:$("total-score"),progressFill:$("progress-fill"),progressTrack:$("progress-track"),rewardList:$("reward-list"),start:$("start-button"),tap:$("squish-button"),hint:$("tap-hint"),character:$("character"),toast:$("toast"),assetNotice:$("asset-notice")};
const animation=new CharacterAnimationController(ui.character);\nconst stage=$("character-stage");\nfunction showTapPoints(){const mark=document.createElement("span");mark.className="tap-points";mark.textContent="+2";mark.setAttribute("aria-hidden","true");const spread=(Math.random()-.5)*54;mark.style.setProperty("--tap-spread",`${spread}px`);stage.append(mark);mark.addEventListener("animationend",()=>mark.remove(),{once:true});}
// Every visible vector part is a sibling layer positioned at its skeleton bind
// point. This keeps world-space bone transforms from being applied twice.
ui.character.querySelectorAll("[data-bone]").forEach((element)=>{
  animation.registerBone(element.dataset.bone,element);
});
let roundScore=0,totalScore=loadTotalScore(),secondsLeft=ROUND_SECONDS,timerId=null,deadline=0,running=false,toastId=null;
let lastUnlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));
function loadTotalScore(){try{const value=Number(localStorage.getItem(STORAGE_KEY));return Number.isSafeInteger(value)&&value>0?value:0}catch{return 0}}
function saveTotalScore(){try{localStorage.setItem(STORAGE_KEY,String(totalScore))}catch{showToast("浏览器无法保存进度，请勿清理网页数据")}}
function showToast(message){ui.toast.textContent=message;ui.toast.classList.add("show");clearTimeout(toastId);toastId=setTimeout(()=>ui.toast.classList.remove("show"),2400)}
function renderRewards(){const unlocked=new Set(getUnlockedRewards(totalScore).map(item=>item.id));ui.totalScore.innerHTML=`${totalScore.toLocaleString()} <small>PTS</small>`;const progress=getProgress(totalScore);ui.progressFill.style.width=`${progress}%`;ui.progressTrack?.setAttribute("aria-valuenow",String(Math.round(progress)));ui.rewardList.querySelectorAll("[data-reward]").forEach(item=>{const yes=unlocked.has(item.dataset.reward);item.classList.toggle("unlocked",yes);item.querySelector(".reward-state").textContent=yes?"已解锁资格":"未解锁"});const next=getNextReward(totalScore);ui.assetNotice.textContent=next?`距离「${next.title}」还差 ${Math.max(0,next.threshold-totalScore)} 分。插画素材接入后会在此展示；当前不会用占位图冒充最终奖励。`:"全部奖励资格已解锁！正式角色插画素材接入后，可在此查看对应奖励。"}
function render(){ui.roundScore.textContent=String(roundScore).padStart(3,"0");ui.timer.innerHTML=`${secondsLeft}<span>s</span>`;renderRewards()}
function updateClock(){if(!running)return;secondsLeft=Math.max(0,Math.ceil((deadline-Date.now())/1000));render();if(secondsLeft<=0)finishRound()}
function startRound(){if(running)return;roundScore=0;secondsLeft=ROUND_SECONDS;deadline=Date.now()+ROUND_SECONDS*1000;running=true;ui.tap.disabled=false;ui.start.disabled=true;ui.start.textContent="挑战进行中…";ui.hint.textContent="捏一下 +2 分！";animation.reset();render();clearInterval(timerId);timerId=setInterval(updateClock,200)}
function tapCharacter(){if(!running||secondsLeft<=0)return;if(Date.now()>=deadline){finishRound();return}roundScore+=POINTS_PER_TAP;totalScore+=POINTS_PER_TAP;saveTotalScore();showTapPoints();animation.play("tap");if(navigator.vibrate)navigator.vibrate(12);const newly=getUnlockedRewards(totalScore).filter(item=>!lastUnlocked.has(item.id));newly.forEach(item=>lastUnlocked.add(item.id));if(newly.length){showToast(`达成 ${newly.map(x=>x.threshold).join(" / ")} 分！「${newly.map(x=>x.title).join("、")}」已解锁`);animation.play("win")}render()}
function finishRound(){if(!running)return;running=false;clearInterval(timerId);timerId=null;secondsLeft=0;ui.tap.disabled=true;ui.start.disabled=false;ui.start.textContent="再来一局 · 30 秒";ui.hint.textContent="本回合结束，休息一下吧";animation.play("idle");showToast(`本回合获得 ${roundScore} 分，累计 ${totalScore} 分`);render()}
ui.start.addEventListener("click",startRound);ui.tap.addEventListener("click",tapCharacter);
if("serviceWorker"in navigator&&(location.protocol==="https:"||location.hostname==="localhost"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}),{once:true});
render();
