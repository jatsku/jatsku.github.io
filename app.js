"use strict";
const $=id=>document.getElementById(id);
const VALUES=[100,200,300,400,500];
let players=[],control=0,board=null,used=new Set(),dailyDoubles=new Set(),soundOn=true;
let cur=null; // {cat,row,value,clue,answer,alts,phase,buzzed,excluded:Set,wager}
let timerId=null,timerEnd=0,timerTotal=0,pendingScorePop=null;

function beep(freq,dur=0.15,type="sine"){if(!soundOn)return;try{const ctx=beep.ctx||(beep.ctx=new(window.AudioContext||window.webkitAudioContext)());const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(.18,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+dur);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+dur);}catch(e){}}

// Category intro: categories reveal one by one (~2.5s, skippable).
let introTimers=[],introFinish=null;
function playCategoryIntro(categories,done){
  const finish=()=>{if(done)done();};
  if(!categories||!categories.length||window.matchMedia("(prefers-reduced-motion: reduce)").matches){finish();return;}
  const ov=$("introOverlay"),wrap=$("introCats");
  if(!ov||!wrap){finish();return;}
  introTimers.forEach(clearTimeout);introTimers=[];
  wrap.innerHTML=categories.map(c=>`<div class="intro-cat">${escapeHtml(c.name||c)}</div>`).join("");
  ov.classList.remove("hidden","intro-out");
  let finished=false;
  const end=()=>{
    if(finished)return;finished=true;
    introTimers.forEach(clearTimeout);introTimers=[];introFinish=null;
    ov.classList.add("intro-out");
    setTimeout(()=>{ov.classList.add("hidden");ov.classList.remove("intro-out");
      document.querySelectorAll("#board").forEach(b=>{b.classList.add("board-reveal");setTimeout(()=>b.classList.remove("board-reveal"),1100);});
      finish();},360);
  };
  introFinish=end;
  [...wrap.children].forEach((el,i)=>{
    introTimers.push(setTimeout(()=>{el.classList.add("show");beep(523+i*110,.16,"triangle");},260+i*340));
  });
  introTimers.push(setTimeout(end,260+categories.length*340+750));
}
window.playCategoryIntro=playCategoryIntro;
document.addEventListener("DOMContentLoaded",()=>{
  const sk=$("introSkip");if(sk)sk.addEventListener("click",()=>{if(introFinish)introFinish();});
});

const sndBuzz=()=>beep(880,.18,"square"),sndGood=()=>{beep(660,.15);setTimeout(()=>beep(990,.25),140)},sndBad=()=>beep(180,.35,"sawtooth"),sndDD=()=>{[523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.22),i*150))};

function norm(s){return (s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/õ/g,"o").replace(/ä/g,"a").replace(/ö/g,"o").replace(/ü/g,"u").replace(/š/g,"s").replace(/ž/g,"z")
 .replace(/^(mis|kes|kus|milline|millised|kuidas|kui palju|mis on|kes on|kus on|mis on see|kes on see)\s+/,"").replace(/^(see|need|tema|ta)\s+/,"")
 .replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();}
function lev(a,b){const m=a.length,n=b.length;if(Math.abs(m-n)>2)return 9;const d=Array.from({length:m+1},(_,i)=>[i,...Array(n).fill(0)]);for(let j=0;j<=n;j++)d[0][j]=j;for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n];}
function isCorrect(input,answer,alts=[]){
  const inp=norm(input);if(!inp)return false;
  for(const cand of [answer,...alts]){const c=norm(cand);
    if(inp===c)return true;
    if(c.length>=5&&lev(inp,c)<=1)return true;
    // accept if all significant words of answer present
    const words=c.split(" ").filter(w=>w.length>2);
    if(words.length>1&&words.every(w=>inp.split(" ").includes(w)))return true;
  }return false;
}

// ---------- setup ----------
function renderNames(){const n=+$("playerCount").value;$("nameFields").innerHTML="";for(let i=0;i<n;i++){const inp=document.createElement("input");inp.placeholder="Mängija "+(i+1)+" nimi";inp.value=["Sander","Mängija 2","Mängija 3","Mängija 4"][i];inp.id="name"+i;$("nameFields").appendChild(inp);}}
$("playerCount").addEventListener("change",renderNames);renderNames();
BOARDS.forEach((b,i)=>{const o=document.createElement("option");o.value=i;o.textContent="Laud "+(i+1)+" — "+b.categories.map(c=>c.name).join(", ");$("boardSelect").appendChild(o);});

$("startBtn").addEventListener("click",()=>{
  const n=+$("playerCount").value;
  players=Array.from({length:n},(_,i)=>({name:($("name"+i).value.trim()||"Mängija "+(i+1)),score:0}));
  let bi=+$("boardSelect").value;if(bi<0)bi=Math.floor(Math.random()*BOARDS.length);
  board=BOARDS[bi];used=new Set();control=0;
  dailyDoubles=new Set();while(dailyDoubles.size<2)dailyDoubles.add(Math.floor(Math.random()*5)+"-"+Math.floor(Math.random()*5));
  $("setup").classList.add("hidden");$("finalView").classList.add("hidden");$("clueView").classList.add("hidden");$("game").classList.remove("hidden");
  renderBoard();playCategoryIntro(board.categories);
});
$("newBtn").addEventListener("click",()=>{stopTimer();if(introFinish)introFinish();$("game").classList.add("hidden");$("clueView").classList.add("hidden");$("finalView").classList.add("hidden");const rv=$("roomView");if(rv)rv.classList.add("hidden");$("setup").classList.remove("hidden");});
$("soundBtn").addEventListener("click",e=>{soundOn=!soundOn;e.target.textContent=soundOn?"🔊":"🔇";});
$("tvBtn").addEventListener("click",()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();});

function renderScores(){
  $("scores").innerHTML=players.map((p,i)=>`<div class="score ${i===control?"control":""} ${pendingScorePop&&pendingScorePop.i===i?(pendingScorePop.good?"pop-good":"pop-bad"):""}"><div class="nm">${escapeHtml(p.name)}${i===control?" ⭐":""}</div><div class="pts">${p.score}</div><div class="key">sumisti: klahv ${i+1}</div></div>`).join("");
}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&#39;"}[c]));}
function renderBoard(){
  renderScores();
  $("status").textContent=players[control].name+" valib ruudu. Alles: "+(25-used.size)+" ruutu.";
  let html=board.categories.map(c=>`<div class="cat">${c.name}</div>`).join("");
  for(let r=0;r<5;r++)for(let c=0;c<5;c++){
    const key=c+"-"+r;
    html+=used.has(key)?`<div class="cell used">·</div>`:`<div class="cell" style="--d:${(r*5+c)*28}ms" data-c="${c}" data-r="${r}">${VALUES[r]}</div>`;
  }
  $("board").innerHTML=html;
  document.querySelectorAll(".cell[data-c]").forEach(el=>el.addEventListener("click",()=>openClue(+el.dataset.c,+el.dataset.r)));
  pendingScorePop=null;
  if(used.size>=25)startFinal();
}

// ---------- timer ----------
function startTimer(sec,onTimeout){stopTimer();timerTotal=sec*1000;timerEnd=Date.now()+timerTotal;
  timerId=setInterval(()=>{const left=timerEnd-Date.now();$("timerFill").style.width=Math.max(0,left/timerTotal*100)+"%";
    if(left<=0){stopTimer();onTimeout();}},100);}
function stopTimer(){if(timerId)clearInterval(timerId);timerId=null;$("timerFill").style.width="100%";}

// ---------- clue flow ----------
function openClue(c,r){
  const cat=board.categories[c];const [clue,answer,alts]=cat.clues[r];
  cur={c,r,value:VALUES[r],clue,answer,alts:alts||[],catName:cat.name,phase:"buzz",buzzed:null,excluded:new Set(),wager:null,dd:dailyDoubles.has(c+"-"+r)};
  $("game").classList.add("hidden");$("clueView").classList.remove("hidden");
  $("clueText").classList.remove("clue-anim");void $("clueText").offsetWidth;$("clueText").classList.add("clue-anim");
  $("feedback").textContent="";$("feedback").className="";
  $("answerArea").classList.add("hidden");$("wagerArea").classList.add("hidden");$("backBtn").classList.add("hidden");
  $("hostRight").classList.add("hidden");$("hostWrong").classList.add("hidden");$("hostReveal").classList.remove("hidden");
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
    renderBuzz();
    startTimer(20,buzzTimeout);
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
  sndBuzz();stopTimer();cur.phase="answer";cur.buzzed=i;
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
$("submitAnswer").addEventListener("click",()=>judge(isCorrect($("answerInput").value,cur.answer,cur.alts)));
$("answerInput").addEventListener("keydown",e=>{if(e.key==="Enter")$("submitAnswer").click();});
$("submitWager").addEventListener("click",()=>{
  const max=Math.max(players[control].score,500);
  let w=Math.round(+$("wagerInput").value||0);w=Math.max(5,Math.min(max,w));
  cur.wager=w;cur.phase="answer";cur.buzzed=control;
  $("wagerArea").classList.add("hidden");
  $("clueMeta").textContent="★ KULDPANUS ★ "+cur.catName+" · panus "+w;
  $("clueText").textContent=cur.clue;
  $("clueText").classList.remove("clue-anim");void $("clueText").offsetWidth;$("clueText").classList.add("clue-anim");
  $("answeringWho").textContent=players[control].name+" vastab:";
  $("answerArea").classList.remove("hidden");$("answerInput").value="";$("answerInput").focus();
  $("hostRight").classList.remove("hidden");$("hostWrong").classList.remove("hidden");
  startTimer(45,()=>judge(false,"Aeg läbi! "));
});
function judge(correct,prefix=""){
  if(!cur||cur.phase!=="answer")return;
  stopTimer();const i=cur.buzzed,amt=cur.wager??cur.value;
  $("hostRight").classList.add("hidden");$("hostWrong").classList.add("hidden");
  if(correct){
    players[i].score+=amt;control=i;sndGood();pendingScorePop={i,good:true};
    finishClue(prefix+"✓ Õige, "+players[i].name+"! +"+amt+" · Vastus: "+cur.answer,true);
  }else{
    players[i].score-=amt;sndBad();cur.excluded.add(i);pendingScorePop={i,good:false};
    $("answerArea").classList.add("hidden");
    if(cur.dd||cur.excluded.size>=players.length){
      finishClue(prefix+"✗ Vale, "+players[i].name+". −"+amt+" · Õige vastus: "+cur.answer,false);
    }else{
      cur.phase="buzz";cur.buzzed=null;
      $("feedback").textContent=prefix+"✗ Vale, "+players[i].name+" (−"+amt+"). Teised, sumistage!";
      $("feedback").className="bad pop";
      renderBuzz();startTimer(12,buzzTimeout);
    }
  }
}
function finishClue(msg,good){
  stopTimer();cur.phase="done";used.add(cur.c+"-"+cur.r);
  $("buzzArea").innerHTML="";$("answerArea").classList.add("hidden");$("wagerArea").classList.add("hidden");
  $("feedback").textContent=msg;$("feedback").className=(good?"good":(good===false?"bad":""))+" pop";
  $("backBtn").classList.remove("hidden");$("backBtn").focus();
}
$("backBtn").addEventListener("click",()=>{cur=null;$("clueView").classList.add("hidden");$("game").classList.remove("hidden");renderBoard();});
$("hostReveal").addEventListener("click",()=>{if(cur)$("feedback").textContent="Vastus: "+cur.answer;});
$("hostRight").addEventListener("click",()=>judge(true));
$("hostWrong").addEventListener("click",()=>judge(false));
document.addEventListener("keydown",e=>{
  if(cur&&cur.phase==="buzz"&&["1","2","3","4"].includes(e.key)){const i=+e.key-1;if(i<players.length)buzz(i);}
});

// ---------- final ----------
$("finalBtn").addEventListener("click",startFinal);
let finalState=null;
function startFinal(){
  stopTimer();cur=null;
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
    <input id="fw" type="number" min="0" max="${max}" value="0"> <button class="gold" id="fwBtn">Kinnita panus</button>`;
  $("fwBtn").addEventListener("click",()=>{
    finalState.wagers[i]=Math.max(0,Math.min(max,Math.round(+$("fw").value||0)));
    finalState.idx++;renderFinalWager();
  });
}
function renderFinalAnswer(){
  const f=board.final,i=finalState.idx;
  if(i>=players.length)return renderFinalResults();
  $("finalBody").innerHTML=`<p><b>${f.category}</b></p><div id="clueText">${f.clue}</div>
    <p>${escapeHtml(players[i].name)}, kirjuta vastus salaja:</p>
    <input id="fa" type="text" autocomplete="off" placeholder="Vastus…"> <button class="gold" id="faBtn">Kinnita</button>`;
  $("fa").focus();
  const go=()=>{finalState.answers[i]=$("fa").value;finalState.idx++;renderFinalAnswer();};
  $("faBtn").addEventListener("click",go);
  $("fa").addEventListener("keydown",e=>{if(e.key==="Enter")go();});
}
function renderFinalResults(){
  const f=board.final;
  let rows=players.map((p,i)=>{
    const ok=isCorrect(finalState.answers[i],f.answer,f.alts||[]);
    p.score+=ok?finalState.wagers[i]:-finalState.wagers[i];
    return `<div class="finalrow">${ok?"✓":"✗"} <b>${escapeHtml(p.name)}</b>: „${escapeHtml(finalState.answers[i]||"—")}“ · panus ${finalState.wagers[i]} · skoor <b>${p.score}</b></div>`;
  }).join("");
  const best=Math.max(...players.map(p=>p.score));
  const winners=players.filter(p=>p.score===best).map(p=>p.name).join(" ja ");
  sndDD();
  $("finalBody").innerHTML=`<p>Vihje: ${f.clue}</p><p>Õige vastus: <b>${f.answer}</b></p>${rows}
    <p class="winner">🏆 Võitja: ${escapeHtml(winners)} (${best} punkti)</p>
    <button class="gold big" onclick="document.getElementById('newBtn').click()">Mängi uuesti</button>`;
}
