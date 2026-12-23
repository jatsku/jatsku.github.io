"use strict";
/* MuldVillak room mode: Firebase Realtime Database + anonymous auth.
   Host device holds correct answers locally; only clue text/state is synced.
   First buzz wins via a transaction on rooms/<code>/clue/buzz. */

// ---------- pure helpers (unit-tested in Node) ----------
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I,L,O,0,1
function makeCode(rand) {
  rand = rand || Math.random;
  let s = "";
  for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
  return s;
}
function canBuzz(clue, uid, now, lockUntil) {
  if (!clue || clue.phase !== "buzz" || clue.buzz) return false;
  if (now < (clue.armedAt || 0)) return false;
  if (clue.excluded && clue.excluded[uid]) return false;
  if (lockUntil && now < lockUntil) return false;
  return true;
}
// Simulate the transaction: returns new buzz value or null if someone was first.
function applyBuzz(currentBuzz, uid, name, now) {
  if (currentBuzz) return null;
  return { uid: uid, name: name, at: now };
}
function earlyLockoutUntil(now) { return now + 2000; }
if (typeof module !== "undefined" && module.exports) {
  module.exports = { makeCode, canBuzz, applyBuzz, earlyLockoutUntil, CODE_CHARS };
}

// ---------- browser code ----------
if (typeof document !== "undefined") {
const R = { role: null, code: null, uid: null, name: "", ref: null, room: null,
            board: null, answer: null, alts: [], lockUntil: 0, tick: null, fbReady: null, introDone: false, prevScores: null, lastClueAnimKey: null };

function roomMsg(msg) { const el = document.getElementById("roomMsg"); if (el) el.textContent = msg; }
function cfgReady() {
  const c = window.MULDVILLAK_FIREBASE_CONFIG || {};
  return !!(c.apiKey && c.databaseURL && c.projectId);
}
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("Ei saanud laadida: " + src));
    document.head.appendChild(s);
  });
}
async function initFirebase() {
  if (R.fbReady) return R.fbReady;
  if (!cfgReady()) throw new Error("Firebase pole veel seadistatud (firebase-config.js tühi). Vaata README juhiseid. Üksikmäng töötab ikka.");
  R.fbReady = (async () => {
    const v = "10.14.1", base = "https://www.gstatic.com/firebasejs/" + v + "/";
    await loadScript(base + "firebase-app-compat.js");
    await loadScript(base + "firebase-auth-compat.js");
    await loadScript(base + "firebase-database-compat.js");
    firebase.initializeApp(window.MULDVILLAK_FIREBASE_CONFIG);
    const cred = await firebase.auth().signInAnonymously();
    R.uid = cred.user.uid;
  })();
  return R.fbReady;
}
function showRoomView() {
  ["setup", "game", "clueView", "finalView"].forEach(id => document.getElementById(id).classList.add("hidden"));
  document.getElementById("roomView").classList.remove("hidden");
  if (typeof window.setWakeLockWanted === "function") window.setWakeLockWanted(true);
}
function playersList(room) {
  return Object.entries(room.players || {}).map(([uid, p]) => ({ uid, ...p }))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}

async function createRoom() {
  try {
    await initFirebase();
    let bi = +document.getElementById("boardSelect").value;
    if (bi < 0) bi = Math.floor(Math.random() * BOARDS.length);
    const dd = new Set();
    while (dd.size < 2) dd.add(Math.floor(Math.random() * 5) + "-" + Math.floor(Math.random() * 5));
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = makeCode();
      const ref = firebase.database().ref("rooms/" + code);
      const res = await ref.transaction(cur => {
        if (cur) return; // code taken, abort
        return { hostUid: R.uid, createdAt: Date.now(), phase: "lobby", boardIndex: bi,
                 dd: Object.fromEntries([...dd].map(k => [k, true])),
                 players: {}, used: {}, controlUid: null, clue: null, final: null };
      });
      if (res.committed) {
        R.role = "host"; R.code = code; R.ref = ref;
        history.replaceState(null, "", "?room=" + code);
        ref.onDisconnect().update({ hostOnline: false });
        ref.update({ hostOnline: true });
        listenRoom(); showRoomView();
        return;
      }
    }
    roomMsg("Ei saanud ruumikoodi luua, proovi uuesti.");
  } catch (e) { roomMsg(e.message); }
}

async function joinRoom(code, name) {
  try {
    await initFirebase();
    code = (code || "").trim().toUpperCase();
    name = (name || "").trim().slice(0, 24) || "Mängija";
    if (!code) return roomMsg("Sisesta ruumikood.");
    const ref = firebase.database().ref("rooms/" + code);
    const snap = await ref.once("value");
    if (!snap.exists()) return roomMsg("Sellist ruumi pole: " + code);
    const room = snap.val();
    const existing = room.players && room.players[R.uid];
    if (!existing && Object.keys(room.players || {}).length >= 6)
      return roomMsg("Ruum on täis (6 mängijat).");
    await ref.child("players/" + R.uid).update({
      name: name, score: existing ? existing.score : 0,
      joinedAt: existing ? existing.joinedAt : Date.now(), online: true });
    ref.child("players/" + R.uid + "/online").onDisconnect().set(false);
    R.role = "player"; R.code = code; R.name = name; R.ref = ref;
    history.replaceState(null, "", "?room=" + code);
    listenRoom(); showRoomView();
  } catch (e) { roomMsg(e.message); }
}

function listenRoom() {
  R.ref.on("value", snap => {
    R.room = snap.val();
    if (!R.room) return;
    R.board = BOARDS[R.room.boardIndex];
    if (R.role === "host") hostTick();
    renderRoom();
  });
  clearInterval(R.tick);
  R.tick = setInterval(() => { if (R.room) { if (R.role === "host") hostTick(); renderRoomTimers(); } }, 250);
}

// ---------- host actions ----------
function hostStart() {
  const ps = playersList(R.room);
  if (!ps.length) return;
  R.ref.update({ phase: "board", controlUid: ps[0].uid });
}
function hostOpenClue(c, r) {
  const room = R.room;
  if (room.phase !== "board" || (room.used && room.used[c + "-" + r])) return;
  const cat = R.board.categories[c];
  const [clue, answer, alts] = cat.clues[r];
  R.answer = answer; R.alts = alts || [];
  const isDD = !!(room.dd && room.dd[c + "-" + r]);
  if (isDD && typeof sndDD === "function") sndDD();
  R.ref.update({ phase: "clue", pickRequest: null, clue: {
    c, r, value: VALUES[r], catName: cat.name, dd: isDD,
    text: isDD ? null : clue,
    phase: isDD ? "wager" : "buzz",
    armedAt: Date.now() + 3000, // reading time; early buzz = lockout
    buzz: null, excluded: {}, wager: null, answerText: null, reveal: null } });
}
function hostTick() {
  const room = R.room; if (!room) return;
  // control player's phone picked a cell
  if (room.phase === "board" && room.pickRequest && room.pickRequest.uid === room.controlUid) {
    hostOpenClue(room.pickRequest.c, room.pickRequest.r); return;
  }
  const clue = room.clue;
  if (room.phase !== "clue" || !clue) return;
  const now = Date.now();
  if (clue.phase === "wager" && clue.wager != null) {
    // wager in -> reveal clue text, control player answers
    const cat = R.board.categories[clue.c];
    R.answer = cat.clues[clue.r][1]; R.alts = cat.clues[clue.r][2] || [];
    R.ref.child("clue").update({ text: cat.clues[clue.r][0], phase: "answer",
      buzz: { uid: room.controlUid, name: (room.players[room.controlUid] || {}).name || "", at: now },
      answerDeadline: now + 60000 });
    return;
  }
  if (clue.phase === "buzz" && clue.buzz && clue.excluded && clue.excluded[clue.buzz.uid]) {
    R.ref.child("clue/buzz").set(null); return; // invalid buzz, clear
  }
  if (clue.phase === "buzz" && clue.buzz && !clue.answerDeadline) {
    if (typeof sndBuzz === "function") sndBuzz();
    R.ref.child("clue").update({ phase: "answer", answerDeadline: now + 45000 });
    return;
  }
  if (clue.phase === "buzz" && now > (clue.armedAt || 0) + 20000) hostReveal("Keegi ei sumistanud.");
  if (clue.phase === "answer" && clue.answerDeadline && now > clue.answerDeadline && clue.answerText == null)
    hostJudge(false, "Aeg läbi! ");
}
function hostJudge(correct, prefix) {
  const room = R.room, clue = room.clue;
  if (!clue || !clue.buzz) return;
  const uid = clue.buzz.uid, amt = clue.wager != null ? clue.wager : clue.value;
  const delta = correct ? amt : -amt;
  R.ref.child("players/" + uid + "/score").transaction(s => (s || 0) + delta);
  if (correct) {
    R.ref.update({ controlUid: uid });
    hostReveal((prefix || "") + "✓ Õige, " + clue.buzz.name + "! +" + amt);
  } else {
    const excluded = { ...(clue.excluded || {}), [uid]: true };
    const ps = playersList(room);
    if (clue.dd || Object.keys(excluded).length >= ps.length) {
      hostReveal((prefix || "") + "✗ Vale, " + clue.buzz.name + ". −" + amt);
    } else {
      R.ref.child("clue").update({ phase: "buzz", buzz: null, answerText: null,
        answerDeadline: null, excluded, armedAt: Date.now() + 800,
        note: "✗ Vale, " + clue.buzz.name + " (−" + amt + "). Teised, sumistage!" });
    }
  }
}
function hostReveal(note) {
  const clue = R.room.clue;
  const used = { ...(R.room.used || {}), [clue.c + "-" + clue.r]: true };
  R.ref.update({ used, "clue/phase": "reveal", "clue/reveal": R.answer, "clue/note": note });
}
function hostBackToBoard() {
  const done = Object.keys(R.room.used || {}).length >= 25;
  if (done) return hostStartFinal();
  R.ref.update({ phase: "board", clue: null });
}
function hostStartFinal() {
  R.ref.update({ phase: "finalWager", clue: null,
    final: { category: R.board.final.category, clue: null, wagers: {}, answers: {}, judged: false } });
}
function hostFinalClue() {
  R.ref.update({ phase: "finalAnswer", "final/clue": R.board.final.clue });
}
function hostFinalReveal() {
  const f = R.board.final, fin = R.room.final || {};
  if (fin.judged) return;
  const results = {};
  playersList(R.room).forEach(p => {
    const ok = isCorrect((fin.answers || {})[p.uid] || "", f.answer, f.alts || []);
    const wager = (fin.wagers || {})[p.uid] || 0;
    results[p.uid] = { ok, wager };
    R.ref.child("players/" + p.uid + "/score").transaction(s => (s || 0) + (ok ? wager : -wager));
  });
  R.ref.update({ phase: "finalDone", "final/judged": true,
    "final/reveal": f.answer, "final/results": results });
}

// ---------- player actions ----------
async function playerBuzz() {
  const room = R.room, clue = room && room.clue, now = Date.now();
  if (!clue || clue.phase !== "buzz" || clue.buzz) return;
  if (now < (clue.armedAt || 0)) { R.lockUntil = earlyLockoutUntil(now); renderRoom(); return; }
  if (!canBuzz(clue, R.uid, now, R.lockUntil)) return;
  await R.ref.child("clue/buzz").transaction(cur => applyBuzz(cur, R.uid, R.name, Date.now()) || undefined);
}
function playerPick(c, r) {
  if (R.room.controlUid !== R.uid || R.room.phase !== "board") return;
  R.ref.child("pickRequest").set({ c, r, uid: R.uid, at: Date.now() });
}

// ---------- rendering ----------
function scoresHtml(room) {
  const ps = playersList(room);
  const prev = R.prevScores;
  const html = '<div id="scores">' + ps.map(p =>
    `<div class="score ${p.uid === room.controlUid ? "control" : ""} ${prev && prev[p.uid] != null && p.score > prev[p.uid] ? "pop-good" : prev && prev[p.uid] != null && p.score < prev[p.uid] ? "pop-bad" : ""}">
       <div class="nm">${escapeHtml(p.name)}${p.uid === room.controlUid ? " ⭐" : ""}${p.online === false ? " (väljas)" : ""}</div>
       <div class="pts">${p.score}</div></div>`).join("") + "</div>";
  R.prevScores = Object.fromEntries(ps.map(p => [p.uid, p.score]));
  return html;
}
function boardHtml(room, clickable) {
  let html = R.board.categories.map(c => `<div class="cat">${c.name}</div>`).join("");
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
    const used = room.used && room.used[c + "-" + r];
    html += used ? `<div class="cell used" data-cell="${c}-${r}">·</div>`
      : `<div class="cell" style="--d:${(r*5+c)*28}ms" data-cell="${c}-${r}" ${clickable ? `data-pick="${c}-${r}"` : ""}>${VALUES[r]}</div>`;
  }
  return '<div id="board">' + html + "</div>";
}
function renderRoom() {
  const room = R.room, el = document.getElementById("roomBody");
  if (!room || !el) return;
  const saved = {};
  el.querySelectorAll("input").forEach(i => { if (i.id) saved[i.id] = i.value; });
  const focusedId = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : null;
  const ps = playersList(room);
  const joinUrl = location.origin + location.pathname + "?room=" + R.code;
  let h = `<div class="roomcode">Ruum <b>${R.code}</b> · ${R.role === "host" ? "juht (TV)" : escapeHtml(R.name)}</div>`;
  if (room.phase === "lobby") {
    h += `<p class="lead">Mängijad avavad telefonis:<br><b>${joinUrl}</b><br>kood: <b>${R.code}</b></p>
          <p>Liitunud (${ps.length}/6): ${ps.map(p => escapeHtml(p.name)).join(", ") || "—"}</p>`;
    if (R.role === "host") h += `<button class="big gold" id="roomStart" ${ps.length ? "" : "disabled"}>Alusta mängu</button>`;
    else h += "<p>Oota, juht alustab…</p>";
  } else if (room.phase === "board") {
    const control = ps.find(p => p.uid === room.controlUid);
    h += scoresHtml(room) + `<div id="status">${control ? escapeHtml(control.name) : "?"} valib ruudu.</div>`
       + boardHtml(room, R.role === "host" || room.controlUid === R.uid);
    if (R.role === "host") h += `<div class="row center"><button class="gold" id="roomFinal">Viimase küsimuse juurde →</button></div>`;
  } else if (room.phase === "clue" && room.clue) {
    h += scoresHtml(room) + clueHtml(room);
  } else if (room.phase && room.phase.startsWith("final")) {
    h += scoresHtml(room) + finalHtml(room);
  }
  // Capture zoom geometry before the board/clue DOM is replaced, so
  // every client (not just the clicker) gets the expand/shrink effect.
  if (room.phase === "clue" && room.clue && R.lastPhase === "board" &&
      typeof window.captureClueZoomSource === "function")
    window.captureClueZoomSource(room.clue.c, room.clue.r, room.clue.value);
  if (room.phase === "board" && R.lastPhase === "clue" && R.lastClueCell &&
      typeof window.prepareZoomReturn === "function")
    window.prepareZoomReturn(document.getElementById("clueZoomWrap"),
      R.lastClueCell.c, R.lastClueCell.r, "·");
  el.innerHTML = h;
  if (room.phase === "board" && typeof window.finishZoomReturn === "function")
    window.finishZoomReturn();
  if (typeof window.setWakeLockWanted === "function")
    window.setWakeLockWanted(room.phase !== "finalDone");
  if (room.phase === "board" && !R.introDone) {
    R.introDone = true;
    if (typeof window.playCategoryIntro === "function") window.playCategoryIntro(R.board.categories);
  }
  if (room.phase === "clue" && room.clue) {
    // Zoom-expand the clue in once per newly opened clue (and once more
    // when a Kuldpanus clue is revealed after the wager), on host + phones.
    R.lastClueCell = { c: room.clue.c, r: room.clue.r };
    const key = room.clue.c + "-" + room.clue.r + "-" + (room.clue.text || "wager");
    if (key !== R.lastClueAnimKey) {
      R.lastClueAnimKey = key;
      const wrap = document.getElementById("clueZoomWrap");
      if (wrap && typeof window.zoomClueIn === "function")
        window.zoomClueIn(wrap, room.clue.wager != null ? "★" : room.clue.value);
    }
  }
  // Voice reading: host screen only, phones stay silent. Additive
  // display hook; buzz/room logic untouched.
  if (window.mvVoice && R.role === "host") {
    if (room.phase === "clue" && room.clue && room.clue.text &&
        (room.clue.phase === "buzz" || room.clue.phase === "answer")) {
      const vkey = room.clue.c + "-" + room.clue.r + "-" + room.clue.text;
      if (vkey !== R.lastVoiceKey) {
        R.lastVoiceKey = vkey;
        window.mvVoice.auto(window.mvVoice.clueText(room.clue.catName,
          room.clue.wager != null ? null : room.clue.value, room.clue.text));
      }
    } else if (room.phase === "finalAnswer" && room.final && room.final.clue) {
      if (!R.lastVoiceFinal) {
        R.lastVoiceFinal = true;
        window.mvVoice.auto("Viimane küsimus. " + room.final.category + ". " + room.final.clue);
      }
    } else {
      if (room.phase !== "finalAnswer") R.lastVoiceFinal = false;
      if (room.phase !== "clue") R.lastVoiceKey = null;
      window.mvVoice.stop();
    }
  }
  R.lastPhase = room.phase;
  Object.entries(saved).forEach(([id, v]) => { const i = document.getElementById(id); if (i && v) i.value = v; });
  bindRoomButtons();
  if (focusedId) { const i = document.getElementById(focusedId); if (i) i.focus(); }
}
function clueHtml(room) {
  const clue = room.clue;
  let h = `<div id="clueZoomWrap">` + `<div id="clueMeta">${clue.dd ? "★ KULDPANUS ★ " : ""}${escapeHtml(clue.catName)} · ${clue.wager != null ? "panus " + clue.wager : clue.value}</div>`;
  if (clue.note) h += `<div id="feedback">${escapeHtml(clue.note)}</div>`;
  if (clue.phase === "wager") {
    const control = playersList(room).find(p => p.uid === room.controlUid);
    h += `<div id="clueText">Kuldpanus! ${control ? escapeHtml(control.name) : ""} panustab…</div>`;
    if (R.role === "player" && room.controlUid === R.uid) {
      const me = playersList(room).find(p => p.uid === R.uid);
      const max = Math.max(me ? me.score : 0, 500);
      h += `<p>Panus 5–${max}:</p><input id="roomWager" type="number" enterkeyhint="done" min="5" max="${max}" value="${Math.min(200, max)}">
            <button class="gold" id="roomWagerBtn">Panusta</button>`;
    }
    return h + "</div>";
  }
  h += `<div id="clueText">${escapeHtml(clue.text || "")}</div><div id="roomTimer"></div>`;
  if (R.role === "host" && clue.phase !== "reveal")
    h += `<div class="row center"><button id="roomVoiceBtn" title="Loe küsimus ette (ainult juhi ekraan)">🔊 Loe ette</button></div>`;
  if (clue.phase === "buzz") {
    if (R.role === "player") {
      const excluded = clue.excluded && clue.excluded[R.uid];
      h += `<button id="bigBuzz" class="bigbuzz" ${excluded ? "disabled" : ""}>🔔 SUMISTA</button>
            <div id="buzzHint"></div>`;
    } else h += "<p>Ootan sumistamist…</p>";
  } else if (clue.phase === "answer" && clue.buzz) {
    h += `<p class="lead">🔔 ${escapeHtml(clue.buzz.name)} vastab!</p>`;
    if (R.role === "player" && clue.buzz.uid === R.uid && clue.answerText == null) {
      h += `<input id="roomAnswer" type="text" autocomplete="off" enterkeyhint="send" placeholder="Kirjuta vastus…">
            <button class="gold" id="roomAnswerBtn">Vasta</button>`;
    }
    if (clue.answerText != null) h += `<p>Vastus: <b>„${escapeHtml(clue.answerText)}“</b></p>`;
    if (R.role === "host") {
      const auto = clue.answerText != null ? answerMatch(clue.answerText, R.answer, R.alts) : null;
      h += `<div class="row center">
        <button id="roomRight">✓ Õigeks${auto === "correct" ? " (auto: jah)" : auto === "close" ? " (auto: lähedal!)" : ""}</button>
        <button id="roomWrong">✗ Valeks${auto === "wrong" ? " (auto: ei)" : ""}</button></div>
        ${auto === "close" ? "<p class=\"dim\">Vastus on lähedal, kuid võib olla liiga üldine — otsusta sina, juht.</p>" : ""}
        <p class="dim">Õige vastus (ainult juhile): ${escapeHtml(R.answer || "")}</p>`;
    }
  } else if (clue.phase === "reveal") {
    h += `<p class="lead">Õige vastus: <b>${escapeHtml(clue.reveal || "")}</b></p>`;
    if (R.role === "host") h += `<button class="gold big" id="roomBack">Tagasi lauale</button>`;
  }
  return h + "</div>";
}
function finalHtml(room) {
  const fin = room.final || {}, ps = playersList(room);
  let h = `<h2>Viimane küsimus</h2><p>Kategooria: <b>${escapeHtml(fin.category || "")}</b></p>`;
  const submitted = obj => ps.map(p => `${escapeHtml(p.name)} ${(obj || {})[p.uid] != null ? "✓" : "…"}`).join(" · ");
  if (room.phase === "finalWager") {
    h += `<p>Panused: ${submitted(fin.wagers)}</p>`;
    if (R.role === "player" && (fin.wagers || {})[R.uid] == null) {
      const me = ps.find(p => p.uid === R.uid), max = Math.max(me ? me.score : 0, 0);
      h += `<p>Sinu panus 0–${max}:</p><input id="finWager" type="number" enterkeyhint="done" min="0" max="${max}" value="0">
            <button class="gold" id="finWagerBtn">Kinnita panus</button>`;
    }
    if (R.role === "host") h += `<button class="gold" id="finClueBtn">Näita küsimust</button>`;
  } else if (room.phase === "finalAnswer") {
    h += `<div id="clueText">${escapeHtml(fin.clue || "")}</div><p>Vastused: ${submitted(fin.answers)}</p>`;
    if (R.role === "player" && (fin.answers || {})[R.uid] == null)
      h += `<input id="finAnswer" type="text" autocomplete="off" enterkeyhint="send" placeholder="Vastus…">
            <button class="gold" id="finAnswerBtn">Kinnita</button>`;
    if (R.role === "host") h += `<button id="roomFinalVoiceBtn" title="Loe viimane küsimus ette (ainult juhi ekraan)">🔊 Loe ette</button> <button class="gold" id="finRevealBtn">Avalda tulemused</button>`;
  } else if (room.phase === "finalDone") {
    const best = Math.max(...ps.map(p => p.score));
    h += `<p>Õige vastus: <b>${escapeHtml(fin.reveal || "")}</b></p>` + ps.map(p => {
      const res = (fin.results || {})[p.uid] || {};
      return `<div class="finalrow">${res.ok ? "✓" : "✗"} <b>${escapeHtml(p.name)}</b>:
        „${escapeHtml((fin.answers || {})[p.uid] || "—")}“ · panus ${res.wager || 0} · skoor <b>${p.score}</b></div>`;
    }).join("") + `<p class="winner">🏆 ${ps.filter(p => p.score === best).map(p => escapeHtml(p.name)).join(" ja ")} (${best})</p>`;
  }
  return h;
}
function renderRoomTimers() {
  const room = R.room; if (!room || !room.clue) return;
  const hint = document.getElementById("buzzHint"), btn = document.getElementById("bigBuzz");
  const now = Date.now(), clue = room.clue;
  if (hint && clue.phase === "buzz") {
    if (now < R.lockUntil) hint.textContent = "Liiga vara! Lukus " + Math.ceil((R.lockUntil - now) / 1000) + " s";
    else if (now < clue.armedAt) hint.textContent = "Loe küsimust… sumisti avaneb kohe (vara vajutus = lukk!)";
    else hint.textContent = "SUMISTA NÜÜD!";
    if (btn) btn.classList.toggle("armed", now >= clue.armedAt && now >= R.lockUntil);
  }
  const t = document.getElementById("roomTimer");
  if (t && clue.phase === "answer" && clue.answerDeadline)
    t.textContent = "Aega: " + Math.max(0, Math.ceil((clue.answerDeadline - now) / 1000)) + " s";
}
function bindRoomButtons() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", () => {
    if (el.dataset.submitted) return; // Enter + click / double-tap: submit once
    if (["roomWagerBtn", "roomAnswerBtn", "finWagerBtn", "finAnswerBtn"].includes(id)) {
      el.dataset.submitted = "1"; el.disabled = true;
    }
    fn();
  }); };
  on("roomStart", hostStart); on("roomFinal", hostStartFinal);
  on("roomVoiceBtn", () => { const c = R.room && R.room.clue;
    if (c && window.mvVoice) window.mvVoice.speak(window.mvVoice.clueText(
      c.catName, c.wager != null ? null : c.value, c.text)); });
  on("roomFinalVoiceBtn", () => { const f = R.room && R.room.final;
    if (f && window.mvVoice) window.mvVoice.speak(
      "Viimane küsimus. " + f.category + ". " + f.clue); });
  on("roomBack", hostBackToBoard); on("roomRight", () => hostJudge(true));
  on("roomWrong", () => hostJudge(false));
  on("finClueBtn", hostFinalClue); on("finRevealBtn", hostFinalReveal);
  on("bigBuzz", playerBuzz);
  on("roomWagerBtn", () => {
    const me = playersList(R.room).find(p => p.uid === R.uid);
    const max = Math.max(me ? me.score : 0, 500);
    const w = Math.max(5, Math.min(max, Math.round(+document.getElementById("roomWager").value || 0)));
    R.ref.child("clue/wager").set(w);
  });
  on("roomAnswerBtn", () => R.ref.child("clue/answerText").set(document.getElementById("roomAnswer").value));
  on("finWagerBtn", () => {
    const me = playersList(R.room).find(p => p.uid === R.uid);
    const max = Math.max(me ? me.score : 0, 0);
    const w = Math.max(0, Math.min(max, Math.round(+document.getElementById("finWager").value || 0)));
    R.ref.child("final/wagers/" + R.uid).set(w);
  });
  on("finAnswerBtn", () => R.ref.child("final/answers/" + R.uid).set(document.getElementById("finAnswer").value));
  document.querySelectorAll("[data-pick]").forEach(el => el.addEventListener("click", () => {
    const [c, r] = el.dataset.pick.split("-").map(Number);
    const open = () => { if (R.role === "host") hostOpenClue(c, r); else playerPick(c, r); };
    if (typeof window.zoomCellThen === "function") window.zoomCellThen(el, open); else open();
  }));
  // Enter submits like tapping the button: clue answer, Kuldpanus wager,
  // final wager and final answer on the player's phone.
  if (typeof window.bindEnterSubmit === "function") {
    window.bindEnterSubmit(document.getElementById("roomAnswer"), "roomAnswerBtn");
    window.bindEnterSubmit(document.getElementById("roomWager"), "roomWagerBtn");
    window.bindEnterSubmit(document.getElementById("finWager"), "finWagerBtn");
    window.bindEnterSubmit(document.getElementById("finAnswer"), "finAnswerBtn");
  }
  const ans = document.getElementById("roomAnswer");
  if (ans) ans.focus();
}

// ---------- setup panel wiring ----------
document.getElementById("createRoomBtn").addEventListener("click", createRoom);
document.getElementById("joinRoomBtn").addEventListener("click", () =>
  joinRoom(document.getElementById("joinCode").value, document.getElementById("joinName").value));
if (typeof window.bindEnterSubmit === "function") {
  window.bindEnterSubmit(document.getElementById("joinCode"), "joinRoomBtn");
  window.bindEnterSubmit(document.getElementById("joinName"), "joinRoomBtn");
}
const params = new URLSearchParams(location.search);
if (params.get("room")) {
  document.getElementById("joinCode").value = params.get("room").toUpperCase();
  roomMsg("Sisesta nimi ja vajuta „Liitu ruumiga“.");
  document.getElementById("joinName").focus();
}
if (!cfgReady()) roomMsg("Ruumi-mäng ootab Firebase seadistust (vt README). Üksikmäng töötab.");
// Additive hook for the global scoreboard (app.js): share the same Firebase
// app + anonymous auth as rooms. Room/buzz logic above is unchanged.
window.MuldVillakFirebase = {
  init: initFirebase,
  uid: () => R.uid,
  db: () => firebase.database(),
  serverTimestamp: () => firebase.database.ServerValue.TIMESTAMP
};
}
