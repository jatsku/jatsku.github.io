"use strict";
const $=id=>document.getElementById(id);
// Enter in a text/number field acts exactly like clicking its submit
// button (mouse/tap). Guarded against key-repeat, IME composition and
// double-binding, and preventDefault stops any implicit form submit.
function bindEnterSubmit(input,button){
  if(!input||input.dataset.enterBound)return;
  input.dataset.enterBound="1";
  input.addEventListener("keydown",e=>{
    if(e.key!=="Enter"||e.repeat||e.isComposing)return;
    e.preventDefault();
    const btn=typeof button==="string"?$(button):button;
    if(btn&&!btn.disabled)btn.click();
  });
}
window.bindEnterSubmit=bindEnterSubmit;
const VALUES=[100,200,300,400,500];
let players=[],control=0,board=null,boardIdx=-1,used=new Set(),dailyDoubles=new Set(),soundOn=true;
let stats={answered:0,correct:0,streak:0,best:0},finalCounted=false,scoreboardRecorded=false,lastScoreboardId=null;
let gameStartedAt=0,currentGameId=null;
let cur=null; // {cat,row,value,clue,answer,alts,phase,buzzed,excluded:Set,wager}
let timerId=null,timerEnd=0,timerTotal=0,pendingScorePop=null,timerCb=null,timerPaused=false,timerRemaining=0;


// ---------- screen wake lock (keep phone screen awake during play) ----------
let wakeEnabled=true,wakeWanted=false,wakeSentinel=null,wakeRequesting=false;
try{wakeEnabled=localStorage.getItem("muldvillakWake")!=="off";}catch(e){}
function wakeSupported(){return "wakeLock" in navigator&&typeof navigator.wakeLock.request==="function";}
function updateWakeBtn(){
  const b=$("wakeBtn");if(!b)return;
  b.classList.toggle("wake-active",!!wakeSentinel);
  b.classList.toggle("wake-off",!wakeEnabled);
  b.classList.toggle("wake-unsupported",!wakeSupported());
  b.setAttribute("aria-pressed",wakeEnabled?"true":"false");
  b.textContent=wakeSentinel?"☀️ Ekraan ärkvel":(wakeEnabled?"☀️ Ekraan":"🌙 Ekraan");
  b.title=!wakeSupported()?"Ekraani ärkvel hoidmine pole selles brauseris toetatud (nt vanem iOS Safari) — vajadusel pikenda telefoni ekraani väljalülitusaega seadetes"
    :wakeSentinel?"Ekraan püsib mängu ajal ärkvel. Vajuta, et välja lülitada."
    :wakeEnabled?"Ekraan hoitakse mängu ajal ärkvel. Vajuta, et välja lülitada."
    :"Ekraani ärkvel hoidmine on välja lülitatud. Vajuta, et sisse lülitada.";
}
async function requestWakeLock(){
  if(!wakeEnabled||!wakeWanted||wakeSentinel||wakeRequesting||!wakeSupported()){updateWakeBtn();return;}
  if(document.visibilityState!=="visible"){updateWakeBtn();return;}
  wakeRequesting=true;
  try{
    const sentinel=await navigator.wakeLock.request("screen");
    wakeSentinel=sentinel;
    sentinel.addEventListener("release",()=>{if(wakeSentinel===sentinel)wakeSentinel=null;updateWakeBtn();});
  }catch(e){wakeSentinel=null;/* denied / low battery / unsupported: play on without it */}
  wakeRequesting=false;updateWakeBtn();
}
async function releaseWakeLock(){
  const s=wakeSentinel;wakeSentinel=null;updateWakeBtn();
  if(s){try{await s.release();}catch(e){}}
}
function setWakeLockWanted(on){
  wakeWanted=!!on;
  if(wakeWanted)requestWakeLock();else releaseWakeLock();
  updateWakeBtn();
}
window.setWakeLockWanted=setWakeLockWanted;
// Some browsers only grant wake lock after a user gesture; any tap retries.
document.addEventListener("pointerdown",()=>{if(wakeWanted&&!wakeSentinel)requestWakeLock();});
document.addEventListener("visibilitychange",()=>{
  // Browser auto-releases wake lock when tab hidden; reacquire on return.
  if(document.visibilityState==="visible"&&wakeWanted)requestWakeLock();
});
document.addEventListener("DOMContentLoaded",()=>{
  const b=$("wakeBtn");
  if(b)b.addEventListener("click",()=>{
    wakeEnabled=!wakeEnabled;
    try{localStorage.setItem("muldvillakWake",wakeEnabled?"on":"off");}catch(e){}
    if(wakeEnabled&&wakeWanted)requestWakeLock();else if(!wakeEnabled)releaseWakeLock();
    updateWakeBtn();
  });
  updateWakeBtn();
});

function beep(freq,dur=0.15,type="sine"){if(!soundOn)return;try{const ctx=beep.ctx||(beep.ctx=new(window.AudioContext||window.webkitAudioContext)());const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(.18,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+dur);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+dur);}catch(e){}}

// Category intro: separate slides under "Tänased teemad:". One topic
// arrives, stays for 1 second, leaves, then the next topic arrives.
// The CSS slide animation is 1.65s: 0.35s in, 1s held, 0.3s out.
let introTimers=[],introFinish=null,introRun=0;
function playCategoryIntro(categories,done){
  const finish=()=>{if(done)done();};
  if(!categories||!categories.length||window.matchMedia("(prefers-reduced-motion: reduce)").matches){finish();return;}
  const ov=$("introOverlay"),wrap=$("introCats"),progress=$("introProgress");
  if(!ov||!wrap){finish();return;}
  const run=++introRun;
  introTimers.forEach(clearTimeout);introTimers=[];
  wrap.innerHTML="";
  if(progress)progress.textContent="";
  ov.classList.remove("hidden","intro-out");
  let finished=false;
  const end=()=>{
    if(finished||run!==introRun)return;finished=true;
    introTimers.forEach(clearTimeout);introTimers=[];introFinish=null;
    ov.classList.add("intro-out");
    introTimers.push(setTimeout(()=>{
      if(run!==introRun)return;
      ov.classList.add("hidden");ov.classList.remove("intro-out");
      wrap.innerHTML="";if(progress)progress.textContent="";
      document.querySelectorAll("#board").forEach(b=>{b.classList.add("board-reveal");setTimeout(()=>b.classList.remove("board-reveal"),1100);});
      finish();
    },360));
  };
  introFinish=end;
  const slideMs=1650,gapMs=90,firstMs=300;
  categories.forEach((c,i)=>{
    introTimers.push(setTimeout(()=>{
      if(finished||run!==introRun)return;
      wrap.innerHTML=`<div class="intro-cat">${escapeHtml(c.name||c)}</div>`;
      if(progress)progress.textContent=(i+1)+" / "+categories.length;
      beep(523+i*110,.16,"triangle");
    },firstMs+i*(slideMs+gapMs)));
  });
  introTimers.push(setTimeout(end,firstMs+categories.length*slideMs+(categories.length-1)*gapMs));
}
window.playCategoryIntro=playCategoryIntro;
document.addEventListener("DOMContentLoaded",()=>{
  const sk=$("introSkip");if(sk)sk.addEventListener("click",()=>{if(introFinish)introFinish();});
});

function reducedMotion(){return window.matchMedia("(prefers-reduced-motion: reduce)").matches;}
// JeopardyLabs-style question transition: the chosen value cell smoothly
// expands (FLIP zoom) into the full clue panel, and shrinks back to its
// board cell afterwards. A fixed overlay carries the cell's look/label
// while the real clue fades in underneath; no 3D flip. Reduced motion
// gets a plain fade instead.
let pendingClueZoom=null,pendingZoomReturn=null,zoomClickBusy=false;
function plainRect(el){
  if(!el)return null;
  const r=el.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  return {left:r.left,top:r.top,width:r.width,height:r.height};
}
function findBoardCell(c,r){
  return document.querySelector(`[data-cell="${c}-${r}"]`)||
    document.querySelector(`.cell[data-c="${c}"][data-r="${r}"]`)||
    document.querySelector(`[data-pick="${c}-${r}"]`);
}
function captureClueZoomSource(c,r,label){
  const cell=findBoardCell(c,r),rect=plainRect(cell);
  if(rect)pendingClueZoom={rect,label:label==null?(cell.textContent||"").trim():String(label),at:Date.now()};
  return !!rect;
}
window.captureClueZoomSource=captureClueZoomSource;
function zoomCellThen(el,open){
  if(zoomClickBusy)return;
  if(el){
    const rect=plainRect(el);
    if(rect)pendingClueZoom={rect,label:(el.textContent||"").trim(),at:Date.now()};
    if(!reducedMotion())beep(392,.12,"triangle");
  }
  zoomClickBusy=true;setTimeout(()=>{zoomClickBusy=false;},300);
  open();
}
window.zoomCellThen=zoomCellThen;
function makeZoomOverlay(rect,label){
  const o=document.createElement("div");
  o.className="clue-zoom-overlay";o.textContent=label||"";
  o.style.left=rect.left+"px";o.style.top=rect.top+"px";
  o.style.width=rect.width+"px";o.style.height=rect.height+"px";
  o.style.fontSize=Math.max(22,Math.min(84,rect.height*.42))+"px";
  document.body.appendChild(o);return o;
}
function runZoomOverlay(from,to,label,reverse){
  const overlay=makeZoomOverlay(to,label);
  const dx=from.left-to.left,dy=from.top-to.top;
  const sx=Math.max(.02,from.width/to.width),sy=Math.max(.02,from.height/to.height);
  const start=`translate(${dx}px,${dy}px) scale(${sx},${sy})`;
  const anim=overlay.animate([
    {transform:start,opacity:1},
    {transform:"translate(0,0) scale(1,1)",opacity:1,offset:reverse?.82:.72},
    {transform:"translate(0,0) scale(1,1)",opacity:0}
  ],{duration:reverse?520:620,easing:"cubic-bezier(.22,.9,.24,1)",fill:"both"});
  const done=()=>overlay.remove();
  if(anim&&anim.finished)anim.finished.then(done).catch(done);
  setTimeout(done,reverse?650:760);
}
function fadeClueIn(el){
  el.classList.remove("clue-fade-in");void el.offsetWidth;el.classList.add("clue-fade-in");
  setTimeout(()=>el.classList.remove("clue-fade-in"),520);
}
function zoomClueIn(el,label){
  if(!el)return;
  const to=plainRect(el);
  if(reducedMotion()||!to){fadeClueIn(el);pendingClueZoom=null;return;}
  let from=null,text=label==null?"":String(label);
  if(pendingClueZoom&&Date.now()-pendingClueZoom.at<10000){
    from=pendingClueZoom.rect;if(!text)text=pendingClueZoom.label;
  }
  pendingClueZoom=null;
  if(!from){ // joined mid-clue / wager reveal: gentle expand from centre
    const w=to.width*.42,h=to.height*.42;
    from={left:to.left+(to.width-w)/2,top:to.top+(to.height-h)/2,width:w,height:h};
  }
  runZoomOverlay(from,to,text,false);
  if(el.animate)el.animate(
    [{opacity:0,transform:"translateY(10px)"},{opacity:1,transform:"none"}],
    {duration:420,delay:190,easing:"ease-out",fill:"backwards"});
}
window.zoomClueIn=zoomClueIn;
function prepareZoomReturn(el,c,r,label){
  const rect=plainRect(el);
  pendingZoomReturn=rect?{rect,c,r,label:label==null?"·":String(label),at:Date.now()}:null;
}
window.prepareZoomReturn=prepareZoomReturn;
function finishZoomReturn(){
  const pending=pendingZoomReturn;pendingZoomReturn=null;
  if(!pending||reducedMotion()||Date.now()-pending.at>10000)return;
  const target=plainRect(findBoardCell(pending.c,pending.r));
  if(target)runZoomOverlay(pending.rect,target,pending.label,true);
}
window.finishZoomReturn=finishZoomReturn;
function zoomBackToBoard(c,r,showBoard){
  prepareZoomReturn($("clueView"),c,r,"·");
  showBoard();
  finishZoomReturn();
}

// ---------- voice reading (TTS, host/solo screen only) ----------
// Browser speechSynthesis. Voice picker + speed/pitch saved in
// localStorage; Estonian voices listed first. If the saved voice is
// gone, fall back to an et voice, else default voice with et-EE lang
// (accent may be foreign — "roaster" mode).
// Room mode: room.js only calls these on the host screen; phones silent.
let voiceAuto=false,voiceRate=1,voicePitch=1,voiceChoice="";
try{voiceAuto=localStorage.getItem("muldvillakVoiceAuto")==="on";
  voiceRate=parseFloat(localStorage.getItem("muldvillakVoiceRate"))||1;
  voicePitch=parseFloat(localStorage.getItem("muldvillakVoicePitch"))||1;
  voiceChoice=localStorage.getItem("muldvillakVoiceChoice")||"";}catch(e){}
voiceRate=Math.min(1.3,Math.max(0.7,voiceRate));
voicePitch=Math.min(1.2,Math.max(0.8,voicePitch));
function voiceSupported(){return "speechSynthesis" in window&&typeof SpeechSynthesisUtterance!=="undefined";}
function isEtVoice(v){return /^et([-_]|$)/i.test(v.lang||"")||/estonian|eesti/i.test(v.name||"");}
function allVoices(){
  if(!voiceSupported())return [];
  const vs=(window.speechSynthesis.getVoices()||[]).slice();
  vs.sort((a,b)=>(isEtVoice(b)-isEtVoice(a))||String(a.name).localeCompare(String(b.name)));
  return vs;
}
function pickEtVoice(){return allVoices().find(isEtVoice)||null;}
function chosenVoice(){
  const vs=allVoices();
  if(voiceChoice){
    const hit=vs.find(v=>(v.voiceURI||v.name)===voiceChoice)||vs.find(v=>v.name===voiceChoice);
    if(hit)return hit;
  }
  return vs.find(isEtVoice)||null;
}
function stopVoice(){if(voiceSupported()){try{window.speechSynthesis.cancel();}catch(e){}}}
function speakText(text){
  if(!voiceSupported()||!text)return false;
  stopVoice();
  const u=new SpeechSynthesisUtterance(String(text));
  u.lang="et-EE";u.rate=voiceRate;u.pitch=voicePitch;
  const v=chosenVoice();if(v)u.voice=v;
  try{window.speechSynthesis.speak(u);}catch(e){return false;}
  return true;
}
function clueSpeechText(catName,value,clue){
  return (catName?catName+". ":"")+(value!=null?value+" punkti. ":"")+(clue||"");
}
function autoSpeak(text){if(voiceAuto)speakText(text);}
function readCurrentClue(){
  if(cur&&cur.phase!=="done"){
    if(cur.phase==="wager")return speakText("Kuldpanus! "+cur.catName+". Kui palju panustad?");
    return speakText(clueSpeechText(cur.catName,cur.wager!=null?null:cur.value,cur.clue));
  }
  return false;
}
function readFinalClue(){
  if(board&&board.final)return speakText("Viimane küsimus. "+board.final.category+". "+board.final.clue);
  return false;
}
function populateVoicePicker(){
  const sel=$("voiceSelect");if(!sel)return;
  const vs=allVoices(),cur=chosenVoice();
  sel.innerHTML="";
  if(!vs.length){
    const o=document.createElement("option");o.value="";o.textContent="Hääli ei leitud (brauser ei toeta?)";sel.appendChild(o);
  }
  vs.forEach(v=>{
    const o=document.createElement("option");
    o.value=v.voiceURI||v.name;
    o.textContent=(isEtVoice(v)?"★ Eesti: ":"")+v.name+" ("+(v.lang||"?")+")";
    if(cur&&(v.voiceURI||v.name)===(cur.voiceURI||cur.name))o.selected=true;
    sel.appendChild(o);
  });
  const warn=$("voiceNoEt");
  if(warn)warn.classList.toggle("hidden",vs.some(isEtVoice));
}
function updateVoiceBtns(){
  const auto=$("voiceAutoBtn");
  if(auto){
    auto.textContent=voiceAuto?"🔊 Auto: sees":"🔊 Auto: väljas";
    auto.setAttribute("aria-pressed",voiceAuto?"true":"false");
    if(!voiceSupported()){auto.disabled=true;auto.title="Ettelugemine pole selles brauseris toetatud";}
  }
  ["voiceBtn","finalVoiceBtn"].forEach(id=>{
    const b=$(id);if(b&&!voiceSupported())b.classList.add("hidden");
  });
  const sb=$("voiceSettingsBtn");
  if(sb&&!voiceSupported())sb.classList.add("hidden");
  const rate=$("voiceRate"),pitch=$("voicePitch");
  if(rate)rate.value=voiceRate;
  if(pitch)pitch.value=voicePitch;
  const rv=$("voiceRateVal"),pv=$("voicePitchVal");
  if(rv)rv.textContent=voiceRate.toFixed(2)+"×";
  if(pv)pv.textContent=voicePitch.toFixed(2);
}
if(voiceSupported()&&typeof window.speechSynthesis.addEventListener==="function")
  window.speechSynthesis.addEventListener("voiceschanged",()=>{populateVoicePicker();});
// Shared with room.js (host screen only; additive, buzz logic untouched).
window.mvVoice={speak:speakText,stop:stopVoice,auto:autoSpeak,
  clueText:clueSpeechText,supported:voiceSupported};
document.addEventListener("DOMContentLoaded",()=>{
  const auto=$("voiceAutoBtn");
  if(auto)auto.addEventListener("click",()=>{
    voiceAuto=!voiceAuto;
    try{localStorage.setItem("muldvillakVoiceAuto",voiceAuto?"on":"off");}catch(e){}
    if(!voiceAuto)stopVoice();
    updateVoiceBtns();
  });
  const sb=$("voiceSettingsBtn"),panel=$("voicePanel");
  if(sb&&panel)sb.addEventListener("click",()=>{
    const open=panel.classList.toggle("hidden")===false;
    sb.setAttribute("aria-expanded",open?"true":"false");
    if(open)populateVoicePicker();
  });
  const sel=$("voiceSelect");
  if(sel)sel.addEventListener("change",()=>{
    voiceChoice=sel.value;
    try{localStorage.setItem("muldvillakVoiceChoice",voiceChoice);}catch(e){}
  });
  const rate=$("voiceRate");
  if(rate)rate.addEventListener("input",()=>{
    voiceRate=Math.min(1.3,Math.max(0.7,parseFloat(rate.value)||1));
    try{localStorage.setItem("muldvillakVoiceRate",String(voiceRate));}catch(e){}
    updateVoiceBtns();
  });
  const pitch=$("voicePitch");
  if(pitch)pitch.addEventListener("input",()=>{
    voicePitch=Math.min(1.2,Math.max(0.8,parseFloat(pitch.value)||1));
    try{localStorage.setItem("muldvillakVoicePitch",String(voicePitch));}catch(e){}
    updateVoiceBtns();
  });
  const tb=$("voiceTestBtn");
  if(tb)tb.addEventListener("click",()=>speakText("Tere tulemast MuldVillakusse. Eesti, kolmsada punkti. Kes on see?"));
  const vb=$("voiceBtn");if(vb)vb.addEventListener("click",readCurrentClue);
  const fb=$("finalVoiceBtn");if(fb)fb.addEventListener("click",readFinalClue);
  populateVoicePicker();
  updateVoiceBtns();
});

const sndBuzz=()=>beep(880,.18,"square"),sndGood=()=>{beep(660,.15);setTimeout(()=>beep(990,.25),140)},sndBad=()=>beep(180,.35,"sawtooth"),sndDD=()=>{[523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.22),i*150))};

// Meaningful symbols (@ # % € $ + = …) are kept as separate tokens so a
// symbol answer like "@" does not normalize to empty and get marked wrong.
// Purely typographic punctuation (hyphens in names, apostrophes, full
// stops) is still dropped, and decimal comma/dot are unified ("3,14"="3.14").
function norm(s){return (s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/õ/g,"o").replace(/ä/g,"a").replace(/ö/g,"o").replace(/ü/g,"u").replace(/š/g,"s").replace(/ž/g,"z")
 .replace(/^(mis on see|kes on see|mis on|kes on|kus on|kui palju|millised|milline|kuidas|mis|kes|kus)\s+/,"").replace(/^(see|need|tema|ta)\s+/,"")
 .replace(/(\d)[.,](\d)/g,"$1.$2").replace(/\.(?=\s|$)/g," ")
 .replace(/(^|\s)[-–—](\d)/g,"$1−$2")
 .replace(/([@#%€$£¥+=*\/\\<>^~°§&|×÷±√π∞−])/g," $1 ")
 .replace(/[^a-z0-9@#%€$£¥+=*\/\\<>^~°§&|×÷±√π∞−. ]/g," ")
 .replace(/\s+/g," ").trim();}
function lev(a,b){const m=a.length,n=b.length;if(Math.abs(m-n)>2)return 9;const d=Array.from({length:m+1},(_,i)=>[i,...Array(n).fill(0)]);for(let j=0;j<=n;j++)d[0][j]=j;for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n];}
// Generic descriptor words: answering only one of these is never enough
// ("apteek" for Raeapteek), but dropping one is fine ("hispaania" for
// "hispaania keel", "Pürenee" for "Pürenee poolsaar").
const GENERIC_WORDS=new Set(["apteek","linn","keel","kaart","vain","jogi","jarv","meri","laht","poolsaar","ookean","ulikool","ooperimaja","maestik","saar","magi","isand","rist","maja","tee","turg","plats","riik","aasta","aastat"]);
// Returns "correct" | "close" | "wrong". "close" = clearly on the right
// track but not specific enough yet (e.g. "Rae" for "Raeapteek"): the game
// asks the player to specify once instead of marking it wrong straight away.
function answerMatch(input,answer,alts=[]){
  const inp=norm(input);if(!inp)return "wrong";
  const inpCompact=inp.replace(/ /g,""),inpWords=inp.split(" ");
  let close=false;
  for(const cand of [answer,...alts]){const c=norm(cand);if(!c)continue;
    const cCompact=c.replace(/ /g,""),words=c.split(" ").filter(w=>w.length>2);
    if(inp===c||inpCompact===cCompact)return "correct";
    if(c.length>=5&&lev(inp,c)<=1)return "correct";
    // accept if all significant words of answer present
    if(words.length>1&&words.every(w=>inpWords.includes(w)))return "correct";
    // surname / last significant word alone ("Ernesaks", "merineitsi")
    const last=words[words.length-1];
    if(words.length>1&&last&&last.length>=4&&!GENERIC_WORDS.has(last)&&inp===last)return "correct";
    // answer minus generic descriptors ("hispaania keel" -> "hispaania")
    const core=words.filter(w=>!GENERIC_WORDS.has(w));
    if(core.length&&core.length<words.length&&core.join("").length>=4&&inp===core.join(" "))return "correct";
    // containment either way, covering at least half of the longer form
    // ("raeapte" / "tallinna linn"); a lone generic word never counts
    const shorter=Math.min(inpCompact.length,cCompact.length),longer=Math.max(inpCompact.length,cCompact.length);
    const contained=cCompact.includes(inpCompact)||inpCompact.includes(cCompact);
    if(contained&&shorter>=4&&shorter/longer>=0.5&&!GENERIC_WORDS.has(inp))return "correct";
    // --- close, but not specific / not exact enough ---
    if(contained&&inpCompact.length>=3&&shorter/longer>=0.25&&!GENERIC_WORDS.has(inp))close=true;
    if(Math.max(inp.length,c.length)>=6&&lev(inp,c)<=2)close=true;
    if(words.length>1&&words.some(w=>w.length>=3&&inpWords.includes(w)))close=true;
  }
  return close?"close":"wrong";
}
function isCorrect(input,answer,alts=[]){return answerMatch(input,answer,alts)==="correct";}

// ---------- setup ----------
// Player name chosen at start (Sander 2026-12-23): solo card has its own
// name field, same-device fields keep theirs, room join already had one.
// Last used name is remembered on this device and prefilled everywhere.
const PLAYER_NAME_KEY="muldvillakPlayerName",PLAYER_NAME_MAX=24;
function cleanPlayerName(v,fallback){const s=String(v==null?"":v).trim().slice(0,PLAYER_NAME_MAX);return s||(fallback===undefined?"Mängija":fallback);}
function savedPlayerName(){try{return cleanPlayerName(localStorage.getItem(PLAYER_NAME_KEY),"");}catch(e){return "";}}
function rememberPlayerName(name){
  const clean=cleanPlayerName(name,"");
  try{if(clean)localStorage.setItem(PLAYER_NAME_KEY,clean);else localStorage.removeItem(PLAYER_NAME_KEY);}catch(e){}
  // Keep the three start-screen name fields in sync (solo / same-device
  // player 1 / room join) so whichever mode is picked next shows it.
  // An empty name only clears storage; fields are left as typed.
  if(clean)["soloName","name0","joinName"].forEach(id=>{const el=$(id);if(el&&el.value!==clean)el.value=clean;});
  return clean;
}
function renderNames(){
  const n=+$("playerCount").value;
  const existing=Array.from({length:4},(_,i)=>{const el=$("name"+i);return el?el.value:null;});
  $("nameFields").innerHTML="";
  for(let i=0;i<n;i++){
    const inp=document.createElement("input");
    inp.type="text";inp.maxLength=PLAYER_NAME_MAX;inp.autocomplete="off";
    inp.placeholder=i===0?"Sinu nimi":"Mängija "+(i+1)+" nimi";
    inp.setAttribute("aria-label",inp.placeholder);
    inp.enterKeyHint="go";
    inp.value=existing[i]!=null?existing[i]:(i===0?savedPlayerName():"");
    inp.id="name"+i;
    $("nameFields").appendChild(inp);
    bindEnterSubmit(inp,"startBtn");
    if(i===0)inp.addEventListener("change",()=>rememberPlayerName(inp.value));
  }
}
$("playerCount").addEventListener("change",renderNames);renderNames();
(function initPlayerName(){
  const saved=savedPlayerName();
  const solo=$("soloName");if(solo){solo.value=saved;bindEnterSubmit(solo,"soloBtn");solo.addEventListener("change",()=>rememberPlayerName(solo.value));}
  const join=$("joinName");if(join){if(saved&&!join.value)join.value=saved;join.addEventListener("change",()=>rememberPlayerName(join.value));}
})();

// ---------- local scoreboard (best solo scores, one full board) ----------
// Sander 2026-12-23: "who score best with one table". Local only for now
// (this device, localStorage) — a global leaderboard needs abuse/moderation
// thought first. Entry is added once, only when a solo game truly ends
// (final results), never on pause/quit/abandon.
const SCOREBOARD_KEY="muldvillakScoreboard",SCOREBOARD_MAX=10;
function loadScoreboard(){
  try{
    const raw=JSON.parse(localStorage.getItem(SCOREBOARD_KEY)||"[]");
    if(!Array.isArray(raw))return [];
    return raw.filter(e=>e&&typeof e.score==="number"&&isFinite(e.score))
      .map(e=>({id:String(e.id||""),name:cleanPlayerName(e.name,"Mängija"),score:Math.round(e.score),
        date:String(e.date||""),acc:(typeof e.acc==="number"&&isFinite(e.acc))?Math.round(e.acc):null}))
      .sort((a,b)=>b.score-a.score||((b.acc||0)-(a.acc||0))||String(a.date).localeCompare(String(b.date)))
      .slice(0,SCOREBOARD_MAX);
  }catch(e){return [];}
}
function scoreboardHtml(highlightId){
  const rows=loadScoreboard();
  if(!rows.length)return `<p class="scoreboard-empty">Edetabel on veel tühi — mängi üksikmäng lõpuni ja saa esimeseks! 🏆</p>`;
  const fmtDate=iso=>{const d=new Date(iso);return isNaN(d)?"—":d.toLocaleDateString("et-EE");};
  return `<table class="scoreboard-table"><thead><tr><th>#</th><th>Nimi</th><th>Punktid</th><th>Täpsus</th><th>Kuupäev</th></tr></thead><tbody>`+
    rows.map((e,i)=>`<tr${highlightId&&e.id===highlightId?' class="sb-new"':""}><td class="rank">${i+1}.</td><td>${escapeHtml(e.name)}</td><td class="sb-score">${e.score}</td><td>${e.acc==null?"—":e.acc+"%"}</td><td>${fmtDate(e.date)}</td></tr>`).join("")+
    `</tbody></table>`;
}
function renderScoreboard(){
  const el=$("scoreboardBody");if(el)el.innerHTML=scoreboardHtml(lastScoreboardId);
  const btn=$("clearScoreboardBtn");if(btn)btn.classList.toggle("hidden",!loadScoreboard().length);
}
function recordScoreboardEntry(name,score,acc){
  if(scoreboardRecorded)return null; // once per finished game, re-render safe
  scoreboardRecorded=true;
  const entry={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),
    name:cleanPlayerName(name,"Mängija"),score:Math.round(score),
    date:new Date().toISOString(),acc:(typeof acc==="number"&&isFinite(acc))?Math.round(acc):null};
  const rows=loadScoreboard();rows.push(entry);
  rows.sort((a,b)=>b.score-a.score||((b.acc||0)-(a.acc||0))||String(a.date).localeCompare(String(b.date)));
  try{localStorage.setItem(SCOREBOARD_KEY,JSON.stringify(rows.slice(0,SCOREBOARD_MAX)));}catch(e){}
  lastScoreboardId=entry.id;
  renderScoreboard();
  return entry;
}
(function initScoreboard(){
  renderScoreboard();
  const btn=$("clearScoreboardBtn");
  if(btn)btn.addEventListener("click",()=>{
    if(!loadScoreboard().length)return;
    if(window.confirm&&!window.confirm("Tühjendada edetabel sellel seadmel?"))return;
    try{localStorage.removeItem(SCOREBOARD_KEY);}catch(e){}
    lastScoreboardId=null;renderScoreboard();
  });
})();

// ---------- global scoreboard + anti-cheat ----------
// Honest limit: a pure client game can never be fully cheat-proof without
// server-side game logic. These layers (mirrored in database.rules.json
// .validate rules, so bypassing this JS still hits them) stop casual fakes:
// full board only, theoretical score bounds, count/accuracy consistency,
// minimum plausible duration, one submission per game id, server timestamp,
// auth account at least as old as the game, name filter, no edit/delete.
const SCORE_MIN=-10000,SCORE_MAX=60000,MIN_GAME_SEC=75,MAX_GAME_SEC=4*3600;
function validScoreName(name){
  const s=String(name||"").trim();
  return s.length>=1&&s.length<=24&&/^[A-Za-zÀ-ÖØ-öø-ÿĀ-ž0-9 _.\-']+$/.test(s)
    &&!/https?|www\.|\.ee\b|\.com\b/i.test(s);
}
function validateScoreSubmission(e){
  if(!e||typeof e!=="object")return false;
  if(!validScoreName(e.name))return false;
  if(!Number.isInteger(e.score)||e.score<SCORE_MIN||e.score>SCORE_MAX)return false;
  if(e.cells!==25)return false; // one full board only
  if(!Number.isInteger(e.answered)||e.answered<1||e.answered>26)return false;
  if(!Number.isInteger(e.correct)||e.correct<0||e.correct>e.answered)return false;
  if(!Number.isInteger(e.acc)||e.acc<0||e.acc>100)return false;
  if(Math.abs(e.acc-Math.round(e.correct/e.answered*100))>1)return false;
  if(e.correct===0&&e.score>0)return false;
  if(e.correct===e.answered&&e.score<=0)return false;
  if(!Number.isInteger(e.durationSec)||e.durationSec<MIN_GAME_SEC||e.durationSec>MAX_GAME_SEC)return false;
  if(!Number.isInteger(e.boardIdx)||e.boardIdx<0||e.boardIdx>=BOARDS.length)return false;
  return true;
}
let globalSubmittedGameId=null;
async function submitGlobalScore(entry){
  if(!validateScoreSubmission(entry))return false;
  if(globalSubmittedGameId===currentGameId)return false; // one per game
  const fb=window.MuldVillakFirebase;
  if(!fb||!currentGameId)return false;
  try{
    await fb.init();
    const uid=fb.uid();if(!uid)return false;
    globalSubmittedGameId=currentGameId;
    await fb.db().ref("scores/"+currentGameId).set({
      name:entry.name,score:entry.score,acc:entry.acc,correct:entry.correct,
      answered:entry.answered,cells:entry.cells,durationSec:entry.durationSec,
      boardIdx:entry.boardIdx,uid:uid,ts:fb.serverTimestamp()});
    renderGlobalScoreboard();
    return true;
  }catch(err){return false;} // rules not deployed yet / offline: local board still counts
}
function globalScoreboardHtml(rows){
  if(!rows.length)return `<p class="scoreboard-empty">Üldine edetabel on veel tühi — ole esimene! 🌍</p>`;
  const fmtDate=ts=>{const d=new Date(ts);return isNaN(d)?"—":d.toLocaleDateString("et-EE");};
  return `<table class="scoreboard-table"><thead><tr><th>#</th><th>Nimi</th><th>Punktid</th><th>Täpsus</th><th>Kuupäev</th></tr></thead><tbody>`+
    rows.map((e,i)=>`<tr><td class="rank">${i+1}.</td><td>${escapeHtml(cleanPlayerName(e.name,"Mängija"))}</td><td class="sb-score">${Math.round(e.score)}</td><td>${typeof e.acc==="number"?Math.round(e.acc)+"%":"—"}</td><td>${fmtDate(e.ts)}</td></tr>`).join("")+
    `</tbody></table>`;
}
async function renderGlobalScoreboard(){
  const el=$("globalScoreboardBody");if(!el)return;
  const fb=window.MuldVillakFirebase;
  if(!fb){el.innerHTML=`<p class="scoreboard-empty">Üldine edetabel avaneb varsti.</p>`;return;}
  try{
    await fb.init();
    const snap=await fb.db().ref("scores").orderByChild("score").limitToLast(SCOREBOARD_MAX).once("value");
    const rows=[];
    snap.forEach(child=>{const v=child.val();if(v&&typeof v.score==="number")rows.push(v);});
    rows.sort((a,b)=>b.score-a.score);
    el.innerHTML=globalScoreboardHtml(rows.slice(0,SCOREBOARD_MAX));
  }catch(err){
    el.innerHTML=`<p class="scoreboard-empty">Üldine edetabel avaneb varsti.</p>`;
  }
}
window.addEventListener("load",()=>renderGlobalScoreboard());
BOARDS.forEach((b,i)=>{const o=document.createElement("option");o.value=i;o.textContent="Laud "+(i+1)+" — "+b.categories.map(c=>c.name).join(", ");$("boardSelect").appendChild(o);});

function startGame(names,bi){
  players=names.map((name,i)=>({name:cleanPlayerName(name,i===0?"Mängija":"Mängija "+(i+1)),score:0}));
  if(bi===-2){ // new random board, different from current
    do{bi=Math.floor(Math.random()*BOARDS.length);}while(BOARDS.length>1&&bi===boardIdx);
  }else if(bi<0)bi=Math.floor(Math.random()*BOARDS.length);
  boardIdx=bi;board=BOARDS[bi];used=new Set();control=0;
  stats={answered:0,correct:0,streak:0,best:0};finalCounted=false;scoreboardRecorded=false;lastScoreboardId=null;
  gameStartedAt=Date.now();
  currentGameId="g"+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  // Warm up anonymous Firebase auth at solo start (anti-cheat: submission
  // rules require the auth account to be at least as old as the game).
  if(players.length===1&&window.MuldVillakFirebase)window.MuldVillakFirebase.init().catch(()=>{});
  dailyDoubles=new Set();while(dailyDoubles.size<2)dailyDoubles.add(Math.floor(Math.random()*5)+"-"+Math.floor(Math.random()*5));
  $("setup").classList.add("hidden");$("finalView").classList.add("hidden");$("clueView").classList.add("hidden");$("game").classList.remove("hidden");
  setWakeLockWanted(true);renderBoard();playCategoryIntro(board.categories);
}
$("startBtn").addEventListener("click",()=>{
  const n=+$("playerCount").value;
  const names=Array.from({length:n},(_,i)=>cleanPlayerName($("name"+i).value,i===0?"Mängija":"Mängija "+(i+1)));
  rememberPlayerName(names[0]==="Mängija"?"":names[0]);
  startGame(names,+$("boardSelect").value);
});
$("soloBtn").addEventListener("click",()=>{
  const nameEl=$("soloName")||$("name0");
  const name=cleanPlayerName(nameEl?nameEl.value:"","Mängija");
  rememberPlayerName(name==="Mängija"?"":name);
  startGame([name],+$("boardSelect").value);
});
$("newBtn").addEventListener("click",()=>{stopVoice();setWakeLockWanted(false);stopTimer();if(introFinish)introFinish();$("game").classList.add("hidden");$("clueView").classList.add("hidden");$("finalView").classList.add("hidden");const rv=$("roomView");if(rv)rv.classList.add("hidden");$("setup").classList.remove("hidden");renderScoreboard();});
$("soundBtn").addEventListener("click",e=>{soundOn=!soundOn;e.target.textContent=soundOn?"Heli: sees":"Heli: väljas";});
$("tvBtn").addEventListener("click",()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();});

function renderScores(){
  $("scores").innerHTML=players.map((p,i)=>`<div class="score ${i===control?"control":""} ${pendingScorePop&&pendingScorePop.i===i?(pendingScorePop.good?"pop-good":"pop-bad"):""}"><div class="nm">${escapeHtml(p.name)}${i===control?" ⭐":""}</div><div class="pts">${p.score}</div><div class="key">${players.length===1?"üksikmäng":"sumisti: klahv "+(i+1)}</div></div>`).join("");
}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&#39;"}[c]));}
function renderBoard(){
  renderScores();
  const left=25-used.size;
  $("progressFill").style.width=(used.size/25*100)+"%";
  if(players.length===1){
    $("status").textContent=players[0].name+", vali ruut. Mängitud "+used.size+"/25 · alles "+left+" ruutu.";
    const acc=stats.answered?Math.round(stats.correct/stats.answered*100)+"%":"—";
    const ss=$("soloStats");ss.classList.remove("hidden");
    ss.innerHTML=`👤 <b>${escapeHtml(players[0].name)}</b>: <b>${players[0].score}</b> punkti · 🎯 Õiged <b>${stats.correct}/${stats.answered}</b> (${acc}) · 🔥 Seeria <b>${stats.streak}</b> (parim ${stats.best})`;
  }else{
    $("soloStats").classList.add("hidden");
    $("status").textContent=players[control].name+" valib ruudu. Alles: "+left+" ruutu.";
  }
  let html=board.categories.map(c=>`<div class="cat">${c.name}</div>`).join("");
  for(let r=0;r<5;r++)for(let c=0;c<5;c++){
    const key=c+"-"+r;
    html+=used.has(key)?`<div class="cell used" data-cell="${key}">·</div>`:`<div class="cell" style="--d:${(r*5+c)*28}ms" data-cell="${key}" data-c="${c}" data-r="${r}">${VALUES[r]}</div>`;
  }
  $("board").innerHTML=html;
  document.querySelectorAll(".cell[data-c]").forEach(el=>el.addEventListener("click",()=>zoomCellThen(el,()=>openClue(+el.dataset.c,+el.dataset.r))));
  pendingScorePop=null;
  if(used.size>=25)startFinal();
}

// ---------- timer ----------
function timerTick(){const left=timerEnd-Date.now();$("timerFill").style.width=Math.max(0,left/timerTotal*100)+"%";
  if(left<=0){const cb=timerCb;stopTimer();if(cb)cb();}}
function startTimer(sec,onTimeout){stopTimer();timerTotal=sec*1000;timerEnd=Date.now()+timerTotal;timerCb=onTimeout;
  timerId=setInterval(timerTick,100);}
function stopTimer(){if(timerId)clearInterval(timerId);timerId=null;timerCb=null;timerPaused=false;
  const pb=$("pauseBtn");if(pb)pb.textContent="⏸ Paus";
  const ct=$("clueText");if(ct)ct.classList.remove("paused");
  $("timerFill").style.width="100%";}
$("pauseBtn").addEventListener("click",()=>{
  if(timerPaused){
    timerPaused=false;timerEnd=Date.now()+timerRemaining;
    timerId=setInterval(timerTick,100);
    $("pauseBtn").textContent="⏸ Paus";$("clueText").classList.remove("paused");
    const inp=$("answerInput");if(!$("answerArea").classList.contains("hidden"))inp.focus();
  }else if(timerId){
    timerRemaining=Math.max(0,timerEnd-Date.now());
    clearInterval(timerId);timerId=null;timerPaused=true;
    stopVoice();
    $("pauseBtn").textContent="▶ Jätka";$("clueText").classList.add("paused");
    $("feedback").textContent="⏸ Paus — vihje peidetud, taimer seisab.";
    $("feedback").className="";
  }
});

// ---------- clue flow ----------
function openClue(c,r){
  const cat=board.categories[c];const [clue,answer,alts]=cat.clues[r];
  cur={c,r,value:VALUES[r],clue,answer,alts:alts||[],catName:cat.name,phase:"buzz",buzzed:null,excluded:new Set(),wager:null,dd:dailyDoubles.has(c+"-"+r),closePrompted:false,lastJudgement:null,overrideAvailable:false};
  $("game").classList.add("hidden");$("clueView").classList.remove("hidden");
  zoomClueIn($("clueView"),cur.value);
  $("feedback").textContent="";$("feedback").className="";
  $("answerArea").classList.add("hidden");$("wagerArea").classList.add("hidden");$("backBtn").classList.add("hidden");
  $("hostRight").classList.add("hidden");$("hostWrong").classList.add("hidden");$("overrideBtn").classList.add("hidden");$("hostReveal").classList.remove("hidden");
  if(cur.dd){
    sndDD();
    $("clueMeta").textContent="★ KULDPANUS ★ "+cat.name;
    $("clueText").textContent="Kuldpanus! "+players[control].name+", kui palju panustad?";
    $("buzzArea").innerHTML="";
    const max=Math.max(players[control].score,500);
    $("wagerWho").textContent="Panus 5 kuni "+max+" punkti:";
    $("wagerInput").value=Math.min(200,max);$("wagerInput").max=max;
    $("wagerArea").classList.remove("hidden");cur.phase="wager";cur.buzzed=control;
    $("wagerInput").focus();
  }else{
    $("clueMeta").textContent=cat.name+" · "+cur.value;
    $("clueText").textContent=clue;
    if(players.length===1){
      // solo referee mode: no buzzing against yourself, answer straight away
      cur.phase="answer";cur.buzzed=0;$("buzzArea").innerHTML="";
      $("answeringWho").textContent="Sinu vastus ("+cur.value+" punkti):";
      $("answerArea").classList.remove("hidden");$("answerInput").value="";$("answerInput").focus();
      $("hostRight").classList.remove("hidden");$("hostWrong").classList.remove("hidden");
      autoSpeak(clueSpeechText(cat.name,cur.value,clue));
      startTimer(36,()=>judge(false,"Aeg läbi! "));
    }else{
      renderBuzz();
      autoSpeak(clueSpeechText(cat.name,cur.value,clue));
      startTimer(20,buzzTimeout);
    }
  }
}
function renderBuzz(){
  $("buzzArea").innerHTML=players.map((p,i)=>{
    const ex=cur.excluded.has(i);
    return `<button class="buzz ${ex?"locked":""}" data-i="${i}" ${ex?"disabled":""}>🔔 ${escapeHtml(p.name)} (${i+1})</button>`;
  }).join("");
  document.querySelectorAll(".buzz").forEach(b=>b.addEventListener("click",()=>buzz(+b.dataset.i)));
}
function buzz(i){
  if(!cur||cur.phase!=="buzz"||cur.excluded.has(i))return;
  sndBuzz();stopTimer();cur.phase="answer";cur.buzzed=i;cur.closePrompted=false;cur.overrideAvailable=false;$("overrideBtn").classList.add("hidden");
  $("buzzArea").innerHTML="";
  $("answeringWho").textContent=players[i].name+" vastab ("+(cur.wager??cur.value)+" punkti):";
  $("answerArea").classList.remove("hidden");$("answerInput").value="";$("answerInput").focus();
  $("hostRight").classList.remove("hidden");$("hostWrong").classList.remove("hidden");
  startTimer(36,()=>judge(false,"Aeg läbi! "));
}
function buzzTimeout(){
  if(!cur||cur.phase!=="buzz")return;
  finishClue("Keegi ei sumistanud. Õige vastus: "+cur.answer);
}
$("submitAnswer").addEventListener("click",()=>{
  if(!cur||cur.phase!=="answer")return;
  cur.lastAnswer=$("answerInput").value.trim();
  const verdict=answerMatch(cur.lastAnswer,cur.answer,cur.alts);
  if(verdict==="close"&&!cur.closePrompted){
    cur.closePrompted=true;sndBuzz();
    $("feedback").textContent="Lähedal! Täpsusta vastust — see on veel liiga üldine.";
    $("feedback").className="pop";
    const inp=$("answerInput");inp.focus();inp.select();
    if(!timerPaused)startTimer(20,()=>judge(false,"Aeg läbi! "));
    return;
  }
  judge(verdict==="correct");
});
bindEnterSubmit($("answerInput"),"submitAnswer");
bindEnterSubmit($("wagerInput"),"submitWager");
$("submitWager").addEventListener("click",()=>{
  if(!cur||cur.phase!=="wager")return;
  const max=Math.max(players[control].score,500);
  let w=Math.round(+$("wagerInput").value||0);w=Math.max(5,Math.min(max,w));
  cur.wager=w;cur.phase="answer";cur.buzzed=control;cur.closePrompted=false;
  $("wagerArea").classList.add("hidden");
  $("clueMeta").textContent="★ KULDPANUS ★ "+cur.catName+" · panus "+w;
  $("clueText").textContent=cur.clue;
  zoomClueIn($("clueView"),"★");
  $("answeringWho").textContent=players[control].name+" vastab:";
  $("answerArea").classList.remove("hidden");$("answerInput").value="";$("answerInput").focus();
  $("hostRight").classList.remove("hidden");$("hostWrong").classList.remove("hidden");
  autoSpeak(clueSpeechText(cur.catName,null,cur.clue));
  startTimer(45,()=>judge(false,"Aeg läbi! "));
});
function judge(correct,prefix=""){
  if(!cur||cur.phase!=="answer")return;
  stopVoice();
  if(cur.lastAnswer==null)cur.lastAnswer=$("answerInput").value.trim();
  stopTimer();const i=cur.buzzed,amt=cur.wager??cur.value,streakBefore=stats.streak;
  stats.answered++;
  if(correct){stats.correct++;stats.streak++;stats.best=Math.max(stats.best,stats.streak);}
  else stats.streak=0;
  const yourAns=cur.lastAnswer?` Sinu vastus: „${cur.lastAnswer}“.`:"";
  const streakNote=correct&&stats.streak>=3?` 🔥 Seeria ${stats.streak}!`:"";
  $("hostRight").classList.add("hidden");$("hostWrong").classList.add("hidden");
  if(correct){cur.overrideAvailable=false;$("overrideBtn").classList.add("hidden");
    players[i].score+=amt;control=i;sndGood();pendingScorePop={i,good:true};
    finishClue(prefix+"✓ Õige"+(players.length===1?"":" , "+players[i].name)+"! +"+amt+streakNote+" · Vastus: "+cur.answer,true);
  }else{
    players[i].score-=amt;sndBad();cur.excluded.add(i);pendingScorePop={i,good:false};
    cur.lastJudgement={i,amt,streakBefore};
    cur.overrideAvailable=!!cur.lastAnswer;
    $("overrideBtn").classList.toggle("hidden",!cur.overrideAvailable);
    $("answerArea").classList.add("hidden");
    if(cur.dd||cur.excluded.size>=players.length){
      finishClue(prefix+"✗ Vale"+(players.length===1?"":", "+players[i].name)+". −"+amt+"."+yourAns+" Õige vastus: "+cur.answer,false);
    }else{
      cur.phase="buzz";cur.buzzed=null;
      $("feedback").textContent=prefix+"✗ Vale, "+players[i].name+" (−"+amt+")."+yourAns+" Teised, sumistage!";
      $("feedback").className="bad pop";
      renderBuzz();startTimer(12,buzzTimeout);
    }
  }
}
function finishClue(msg,good){
  stopVoice();stopTimer();cur.phase="done";used.add(cur.c+"-"+cur.r);
  $("buzzArea").innerHTML="";$("answerArea").classList.add("hidden");$("wagerArea").classList.add("hidden");
  $("feedback").textContent=msg;$("feedback").className=(good?"good":(good===false?"bad":""))+" pop";
  $("overrideBtn").classList.toggle("hidden",!(cur&&cur.overrideAvailable));
  $("backBtn").classList.remove("hidden");if(!cur||!cur.overrideAvailable)$("backBtn").focus();
}
$("backBtn").addEventListener("click",()=>{
  stopVoice();
  const c=cur?cur.c:0,r=cur?cur.r:0;
  zoomBackToBoard(c,r,()=>{cur=null;$("clueView").classList.add("hidden");$("game").classList.remove("hidden");renderBoard();});
});
$("hostReveal").addEventListener("click",()=>{stopVoice();if(cur)$("feedback").textContent="Vastus: "+cur.answer;});
$("hostRight").addEventListener("click",()=>{if(cur)cur.lastAnswer=$("answerInput").value.trim();judge(true);});
$("hostWrong").addEventListener("click",()=>{if(cur)cur.lastAnswer=$("answerInput").value.trim();judge(false);});
$("overrideBtn").addEventListener("click",()=>{
  if(!cur||!cur.overrideAvailable||!cur.lastJudgement)return;
  const {i,amt,streakBefore}=cur.lastJudgement;
  cur.overrideAvailable=false;$("overrideBtn").classList.add("hidden");
  players[i].score+=2*amt;control=i; // undo -amt, award +amt
  stats.correct++;stats.streak=streakBefore+1;stats.best=Math.max(stats.best,stats.streak);
  pendingScorePop={i,good:true};sndGood();
  const streakNote=stats.streak>=3?" 🔥 Seeria "+stats.streak+"!":"";
  finishClue("✓ Lugesin õigeks"+(players.length===1?"":", "+players[i].name)+"! +"+amt+" (parandatud)."+streakNote+" · Vastus: "+cur.answer,true);
});
document.addEventListener("keydown",e=>{
  if(cur&&cur.phase==="buzz"&&["1","2","3","4"].includes(e.key)){const i=+e.key-1;if(i<players.length)buzz(i);}
});

// ---------- final ----------
$("finalBtn").addEventListener("click",startFinal);
let finalState=null;
function startFinal(){
  stopVoice();stopTimer();cur=null;
  $("game").classList.add("hidden");$("clueView").classList.add("hidden");$("finalView").classList.remove("hidden");
  finalState={step:"wager",idx:0,wagers:players.map(()=>0),answers:players.map(()=>"")};
  renderFinalWager();
}
function renderFinalWager(){
  const f=board.final,i=finalState.idx;
  if(i>=players.length){finalState.idx=0;return renderFinalAnswer();}
  const max=Math.max(players[i].score,0);
  $("finalBody").innerHTML=`<p>Kategooria: <b>${f.category}</b></p>
    <p>${escapeHtml(players[i].name)} (skoor ${players[i].score}), anna seade edasi ja panusta salaja 0–${max}:</p>
    <input id="fw" type="number" min="0" max="${max}" value="0" enterkeyhint="done"> <button class="gold" id="fwBtn">Kinnita panus</button>`;
  let fwDone=false;
  $("fw").focus();$("fw").select();
  $("fwBtn").addEventListener("click",()=>{
    if(fwDone)return;fwDone=true;$("fwBtn").disabled=true;
    finalState.wagers[i]=Math.max(0,Math.min(max,Math.round(+$("fw").value||0)));
    finalState.idx++;renderFinalWager();
  });
  bindEnterSubmit($("fw"),"fwBtn");
}
function renderFinalAnswer(){
  const f=board.final,i=finalState.idx;
  if(i>=players.length)return renderFinalResults();
  if(i===0)autoSpeak("Viimane küsimus. "+f.category+". "+f.clue);
  $("finalBody").innerHTML=`<p><b>${f.category}</b></p><div id="clueText">${f.clue}</div>
    <p>${escapeHtml(players[i].name)}, kirjuta vastus salaja:</p>
    <input id="fa" type="text" autocomplete="off" placeholder="Vastus…" enterkeyhint="send"> <button class="gold" id="faBtn">Kinnita</button>`;
  $("fa").focus();
  let faDone=false;
  const go=()=>{if(faDone)return;faDone=true;$("faBtn").disabled=true;finalState.answers[i]=$("fa").value;finalState.idx++;renderFinalAnswer();};
  $("faBtn").addEventListener("click",go);
  bindEnterSubmit($("fa"),"faBtn");
}
function soloGrade(acc,score){
  if(acc>=80&&score>0)return "🏆 MuldVillaku meister!";
  if(acc>=60)return "⭐ Tugev mäng!";
  if(acc>=40)return "👍 Hea algus!";
  return "🌱 Harjutamine teeb meistriks!";
}
function renderFinalResults(){
  stopVoice();
  setWakeLockWanted(false); // game over; play-again startGame reacquires
  const f=board.final;
  let rows=players.map((p,i)=>{
    const ok=isCorrect(finalState.answers[i],f.answer,f.alts||[]);
    if(!finalCounted){
      p.score+=ok?finalState.wagers[i]:-finalState.wagers[i];
      if(players.length===1){stats.answered++;if(ok){stats.correct++;stats.streak++;stats.best=Math.max(stats.best,stats.streak);}else stats.streak=0;}
    }
    return `<div class="finalrow">${ok?"✓":"✗"} <b>${escapeHtml(p.name)}</b>: „${escapeHtml(finalState.answers[i]||"—")}“ · panus ${finalState.wagers[i]} · skoor <b>${p.score}</b></div>`;
  }).join("");
  finalCounted=true;
  const best=Math.max(...players.map(p=>p.score));
  const winners=players.filter(p=>p.score===best).map(p=>p.name).join(" ja ");
  sndDD();
  let summary="";
  if(players.length===1){
    const acc=stats.answered?Math.round(stats.correct/stats.answered*100):0;
    const fullBoard=used.size>=25;
    if(fullBoard){
      recordScoreboardEntry(players[0].name,players[0].score,acc); // once; re-render safe
      submitGlobalScore({name:players[0].name,score:players[0].score,acc:acc,
        correct:stats.correct,answered:stats.answered,cells:used.size,
        durationSec:Math.round((Date.now()-gameStartedAt)/1000),boardIdx:boardIdx});
    }
    summary=`<p class="grade">${escapeHtml(players[0].name)} — ${soloGrade(acc,players[0].score)}</p>
      <p class="summary">🎯 Õiged <b>${stats.correct}/${stats.answered}</b> (${acc}%) · 🔥 Parim seeria <b>${stats.best}</b><br>
      ${escapeHtml(players[0].name)}: lõppskoor <b>${players[0].score}</b> punkti · mängitud ruute ${used.size}/25${fullBoard?"":"<br>Edetabelisse läheb ainult täis laud (25/25)."}</p>
      <div class="final-scoreboard"><h3>🏆 Edetabel</h3>${scoreboardHtml(lastScoreboardId)}</div>`;
  }else{
    summary=`<p class="winner">🏆 Võitja: ${escapeHtml(winners)} (${best} punkti)</p>`;
  }
  $("finalBody").innerHTML=`<p>Vihje: ${f.clue}</p><p>Õige vastus: <b>${f.answer}</b></p>${rows}
    ${summary}
    <div class="row center">
      <button class="gold big" id="againRandom">🎲 Uus juhuslik laud</button>
      <button class="gold" id="againSame">🔁 Sama laud uuesti</button>
      <button id="againSetup">↺ Algusesse</button>
    </div>`;
  const names=players.map(p=>p.name);
  $("againRandom").addEventListener("click",()=>startGame(names,-2));
  $("againSame").addEventListener("click",()=>startGame(names,boardIdx));
  $("againSetup").addEventListener("click",()=>$("newBtn").click());
}
