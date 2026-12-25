const $=id=>document.getElementById(id);
const phrase=$("phrase"),voiceSelect=$("voice"),rate=$("rate"),pitch=$("pitch"),status=$("status");
const synth=window.speechSynthesis;
let voices=[];
function loadVoices(){
  if(!synth){status.textContent="当前浏览器不支持语音合成。请尝试 Chrome 或系统浏览器。";voiceSelect.innerHTML="<option>不支持语音合成</option>";$("speak").disabled=true;return}
  voices=synth.getVoices();
  const previous=voiceSelect.value;
  voiceSelect.innerHTML="";
  const sorted=[...voices].sort((a,b)=>{
    const az=/zh|cmn/i.test(a.lang)?0:1,bz=/zh|cmn/i.test(b.lang)?0:1;
    return az-bz||a.name.localeCompare(b.name);
  });
  if(!sorted.length){voiceSelect.innerHTML="<option value=''>系统声音尚未就绪</option>";status.textContent="正在等待系统语音列表…";return}
  sorted.forEach((v)=>{const o=document.createElement("option");o.value=String(voices.indexOf(v));o.textContent=v.name+" · "+v.lang+(v.default?" · 默认":"");voiceSelect.append(o)});
  const preferred=sorted.find(v=>/^zh/i.test(v.lang))||sorted[0];
  voiceSelect.value=previous!==""&&voices[Number(previous)]?previous:String(voices.indexOf(preferred));
  status.textContent="已读取 "+voices.length+" 个设备声音。中文声音排在前面；音色取决于手机系统。";
}
function speak(){
  if(!synth)return;
  const text=phrase.value.trim();if(!text){status.textContent="先写一句想听的话吧。";return}
  synth.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  const chosen=voices[Number(voiceSelect.value)];
  if(chosen)utterance.voice=chosen;
  utterance.lang=chosen?.lang||"zh-CN";
  utterance.rate=Number(rate.value);utterance.pitch=Number(pitch.value);
  utterance.onstart=()=>status.textContent="正在播放…";
  utterance.onend=()=>status.textContent="播放完成。换一句再试试？";
  utterance.onerror=e=>status.textContent="播放失败："+e.error+"。可换一个声音再试。";
  synth.speak(utterance);
}
$("speak").addEventListener("click",speak);
$("stop").addEventListener("click",()=>{synth?.cancel();status.textContent="已停止播放。"});
rate.addEventListener("input",()=> $("rate-value").textContent=Number(rate.value).toFixed(2));
pitch.addEventListener("input",()=> $("pitch-value").textContent=Number(pitch.value).toFixed(2));
document.querySelectorAll("[data-phrase]").forEach(b=>b.addEventListener("click",()=>{phrase.value=b.dataset.phrase}));
if(synth){loadVoices();synth.addEventListener?.("voiceschanged",loadVoices);setTimeout(loadVoices,700)}
