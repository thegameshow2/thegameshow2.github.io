// Guess Who: the player screen (phones, and the "My play area" on the host page).
// mount(el, env) draws into `el`, listens to games/<room>/players, games/<room>/guess and games/<room>/guessCfg (subject + what
// players may submit), and returns an unmount function.
// env: the page's common.js exports + { getPid(), sfx? }. Nothing here is specific to a page.
import { esc, arr, setHtml } from "../ui.js";
import { isUrl, rankPlayers, face, isText, isUpload, textOf, cleanLink, pageLinkHint, TEXT_MAX } from "./guess-logic.js";

const grow = ta => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + 2 + "px"; };
const NOTES_MAX = 2000;
const TABS = { link: "Image link", upload: "Upload photo", text: "Text" };
export const kindsFor = allow => allow === "images" ? ["link", "upload"] : allow === "text" ? ["text"] : ["link", "upload", "text"];

// loads an image link the way every screen will show it (no referrer), and says whether it really is a picture
function checkImage(url) {
  return new Promise(res => {
    const img = new Image(), t = setTimeout(() => done(false, "The image took too long to load. Try another link, or upload the photo instead."), 12000);
    const done = (ok, msg) => { clearTimeout(t); img.onload = img.onerror = null; res({ ok, msg }); };
    img.referrerPolicy = "no-referrer";
    img.onload = () => img.naturalWidth >= 16 ? done(true, "") : done(false, "That link gives a tiny or empty picture.");
    img.onerror = () => done(false, "That link does not show an image (it may be a web page, or the site blocks sharing).");
    img.src = url;
  });
}
// a photo from the phone, shrunk to a small JPEG (about 100 KB) so it can be stored with the game and loads fast on every screen
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("not an image")); i.src = url; });
    const k = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    let q = 0.82, d = c.toDataURL("image/jpeg", q);
    while (d.length > 150000 && q > 0.4) { q -= 0.1; d = c.toDataURL("image/jpeg", q); }
    return d;
  } finally { URL.revokeObjectURL(url); }
}
const HOW = `<details class="g-how"><summary>How do I copy an image link?</summary><ol>
  <li>Open the picture itself (on Google Images: tap it, then tap it again so it opens large).</li>
  <li>Press and hold the picture, then choose <b>Copy image address</b> / <b>Copy image link</b> (not "Copy link").</li>
  <li>Paste it here. When the picture shows in the preview, the link works.</li>
  <li>Easier: save the picture to your phone and use <b>Upload photo</b>.</li></ol></details>`;

export default {
  mount(el, env) {
    const { R, onValue, set } = env;
    let players = {}, S = {}, cfg = {}, editing = false, submitKey = null, wasRevealed = null, gid = null, lastRound = 0, saveT = 0;
    let tab = null, cand = null, checkTok = 0;   // cand: the pick being prepared {v, ok, msg}
    el.innerHTML = `<div class="g">
      <div id="gSubj" class="g-subject" hidden></div>
      <div id="gHead" class="g-head"></div>
      <div id="gMsg" class="small"></div>
      <div id="gLobby" hidden><div id="gSubmit"></div><div id="gReady" class="g-ready"></div></div>
      <div id="gPlay" hidden>
        <label class="g-notes"><span class="g-lab">My notes</span><textarea id="gNotes" rows="4" maxlength="${NOTES_MAX}" placeholder="Write down what you asked and what you found out…"></textarea></label>
        <div id="gCards" class="g-cards"></div>
      </div>
      <div id="gScores" class="g-scores"></div>
    </div><div id="gModal" class="g-modal" hidden></div>`;
    const q = s => el.querySelector(s);

    // ----- my notes: one free page, saved while typing (guess/notes/<me>), so a refreshed phone gets it back -----
    const notes = q("#gNotes");
    let unsaved = false;
    function saveNotes() {
      clearTimeout(saveT); if (!unsaved) return; unsaved = false;
      if (gid && S.phase !== "lobby" && el.isConnected) set(R(`guess/notes/${env.getPid()}`), notes.value.trim() ? notes.value : null);
    }
    notes.addEventListener("input", () => { unsaved = true; grow(notes); clearTimeout(saveT); saveT = setTimeout(saveNotes, 700); });
    notes.addEventListener("blur", saveNotes);
    function clearNotes() { clearTimeout(saveT); unsaved = false; notes.value = ""; }   // a reset / new game: never write old notes into the new game
    function renderNotes() {
      if (document.activeElement !== notes && !unsaved) { const v = S.notes?.[env.getPid()] ?? ""; if (notes.value !== v) notes.value = v; }
      grow(notes);
    }

    // ----- the lobby: submit an image link, a photo from the phone, or a text -----
    function drawSubmit(mine) {
      const box = q("#gSubmit"), kinds = kindsFor(cfg.allow);
      if (mine && !editing) {
        box.innerHTML = `<div class="g-done"><div class="gframe" style="--cw:72px">${face(mine)}</div><div><b>Your pick is in ✓</b><p class="small">It will be given to another player.</p><button class="bad tiny" id="gEdit">Change</button></div></div>`;
        q("#gEdit").onclick = () => { editing = true; cand = null; render(); };
        return;
      }
      if (!kinds.includes(tab)) tab = isText(mine) && kinds.includes("text") ? "text" : kinds[0];
      const tabs = kinds.length > 1 ? `<div class="g-tabs">${kinds.map(k => `<button class="${k === tab ? "on" : ""}" data-tab="${k}">${TABS[k]}</button>`).join("")}</div>` : "";
      const body = {
        link: `<div class="row"><input id="gUrl" class="grow" type="url" inputmode="url" placeholder="https://… (the link of the image itself)" value="${esc(isUrl(mine) ? mine : "")}"></div>${HOW}`,
        upload: `<label class="g-file"><input id="gFile" type="file" accept="image/*"><span>📷 Choose a photo</span></label><p class="small">From your gallery or camera. It is deleted automatically after the game.</p>`,
        text: `<div class="row"><input id="gTxt" class="grow" maxlength="${TEXT_MAX}" placeholder="A name, a word or a phrase" value="${esc(isText(mine) ? textOf(mine) : "")}"></div>`,
      }[tab];
      box.innerHTML = `<span class="g-lab">Your pick</span>${tabs}${body}
        <div class="g-prevbox"><div id="gPrev" class="gframe" style="--cw:120px"></div><div><p id="gStat" class="small"></p><button id="gSend" disabled>Submit</button>${mine ? ' <button id="gCancel" class="bad tiny">Keep my old pick</button>' : ""}</div></div>`;
      box.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { tab = b.dataset.tab; cand = null; drawSubmit(mine); });
      q("#gCancel") && (q("#gCancel").onclick = () => { editing = false; cand = null; render(); });
      if (tab === "link") { const u = q("#gUrl"); let t; u.oninput = () => { clearTimeout(t); t = setTimeout(() => checkLink(u.value), 350); }; u.onkeydown = e => { if (e.key === "Enter") send(); }; if (u.value) checkLink(u.value); }
      if (tab === "upload") q("#gFile").onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        show({ v: "", ok: false, msg: "Preparing the photo…" });
        try { show({ v: await shrink(f), ok: true, msg: "✓ Photo ready. Check it in the preview, then submit." }); }
        catch { show({ v: "", ok: false, msg: "That file could not be opened as a picture. Try another photo." }); }
      };
      if (tab === "text") { const t = q("#gTxt"); t.oninput = () => { const v = t.value.trim(); show(v ? { v: "text:" + v, ok: true, msg: "✓ This is what the other player will see." } : null); }; t.onkeydown = e => { if (e.key === "Enter") send(); }; t.oninput(); }
      q("#gSend").onclick = send;
      show(cand);
    }
    // the preview panel + the status line under it; Submit only works once the preview shows the pick
    function show(c) {
      cand = c; const prev = q("#gPrev"); if (!prev) return;
      prev.innerHTML = c?.v ? face(c.v) : `<span class="g-ph">Preview</span>`;
      prev.classList.toggle("ok", !!c?.ok); prev.classList.toggle("bad", !!c && !c.ok && !!c.v);
      q("#gStat").textContent = c?.msg || (tab === "text" ? "Type your pick." : tab === "upload" ? "Choose a photo." : "Paste a link to an image.");
      q("#gStat").className = "small" + (c && !c.ok && c.msg && !/…$/.test(c.msg) ? " g-err" : "");
      q("#gSend").disabled = !c?.ok;
    }
    async function checkLink(raw) {
      const tok = ++checkTok, url = cleanLink(raw);
      if (!raw.trim()) return show(null);
      if (url !== raw.trim()) { const u = q("#gUrl"); if (u && document.activeElement !== u) u.value = url; }
      if (!isUrl(url)) return show({ v: "", ok: false, msg: "Paste a full link that starts with http:// or https://" });
      const hint = pageLinkHint(url);
      if (hint) return show({ v: "", ok: false, msg: hint + " Open the image, press and hold it, choose “Copy image address”, or use Upload photo." });
      show({ v: url, ok: false, msg: "Checking the link…" });
      const r = await checkImage(url);
      if (tok !== checkTok) return;   // a newer link was pasted meanwhile
      show({ v: url, ok: r.ok, msg: r.ok ? "✓ Image found. Check it in the preview, then submit." : r.msg + " Tip: use Upload photo instead." });
    }
    function send() {
      if (!cand?.ok) return;
      const v = cand.v, pid = env.getPid();
      const save = () => {
        set(R(`guess/images/${pid}`), v);
        set(R(`guess/upAt/${pid}`), isUpload(v) ? Date.now() : null);   // uploads get a time stamp, so the host page can delete them later
        if (isUpload(v)) set(env.ref(env.db, "uploads/" + env.room), env.serverTimestamp());   // ...or any other host page, if this room's host left
        editing = false; cand = null; closeModal(); render();
      };
      if (isText(v)) return save();
      // images: one last look before it goes in
      const m = q("#gModal");
      m.innerHTML = `<div class="g-mbox card"><h2>Check your image</h2><p>Make sure you see the image you are submitting in the preview panel before clicking submit.</p><div class="gframe ok" style="--cw:min(56vw,220px)">${face(v)}</div><div class="row"><button class="bad" data-m="back">Go back</button><button class="good" data-m="ok">Submit</button></div></div>`;
      m.hidden = false;
      m.onclick = e => { const a = e.target.closest("[data-m]")?.dataset.m; if (a === "ok") save(); else if (a === "back" || e.target === m) closeModal(); };
    }
    const closeModal = () => { const m = q("#gModal"); m.hidden = true; m.innerHTML = ""; };

    function render() {
      const subj = (cfg.subject || "").trim();
      q("#gSubj").hidden = !subj; setHtml(q("#gSubj"), subj ? `<span>Subject</span><b>${esc(subj)}</b>` : "");
      const me = env.getPid(), mine = players[me]; if (!mine) return;
      const phase = S.phase || "lobby", round = S.round || 1, images = S.images || {}, assign = S.assign || {}, rev = S.revealed || {};
      const order = arr(S.order).filter(id => players[id]), inGame = order.includes(me);
      if ((S.gid || null) !== gid || phase === "lobby") { clearNotes(); gid = S.gid || null; lastRound = 0; }   // a reset / new game starts with an empty page
      const nowRound = phase === "playing" ? round : 0;
      if (lastRound && nowRound > lastRound) { env.sfx?.("round"); navigator.vibrate?.([120, 80, 120]); }   // the host started the next round
      lastRound = nowRound;
      setHtml(q("#gHead"), `<span class="who">${esc(mine.name)} · ${mine.score} pts</span><span class="g-pill">${phase === "lobby" ? "Lobby" : phase === "done" ? "Game over" : "Round " + round}</span>`);

      q("#gLobby").hidden = phase !== "lobby";
      q("#gPlay").hidden = !(phase !== "lobby" && inGame);
      q("#gMsg").textContent = phase !== "lobby" && !inGame ? "The game started without you. Watch the scoreboard below." : phase === "done" ? "Everybody guessed. Well played!" : "";

      if (phase === "lobby") {
        const key = (images[me] || "") + "|" + editing + "|" + (cfg.allow || "both");
        if (key !== submitKey) { submitKey = key; drawSubmit(images[me] || ""); }
        const all = Object.entries(players).sort((a, b) => a[1].num - b[1].num), ready = all.filter(([id]) => images[id]).length;
        setHtml(q("#gReady"), `<div class="small">${ready} of ${all.length} players are ready. The host starts the game.</div>` + all.map(([id, p]) => `<span class="g-chip${images[id] ? " ok" : ""}">${images[id] ? "✓" : "…"} ${esc(p.name)}</span>`).join(""));
        wasRevealed = null;
      } else { submitKey = null; if (!q("#gModal").hidden) closeModal(); }

      if (phase !== "lobby" && inGame) {
        const src = images[assign[me]], got = rev[me];
        const mineCard = got
          ? `<div class="gcard me"><div class="gframe ok">${face(src)}<span class="g-badge">+${got.pts}</span></div><div class="gname">It was ${esc(players[assign[me]]?.name || "someone")}'s pick</div></div>`
          : `<div class="gcard q"><div class="gframe">?</div><div class="gname">Who am I?</div></div>`;
        setHtml(q("#gCards"), mineCard + order.filter(id => id !== me).map(id => `<div class="gcard${rev[id] ? " done" : ""}"><div class="gframe">${face(images[assign[id]])}${rev[id] ? `<span class="g-badge">✓ #${rev[id].rank}</span>` : ""}</div><div class="gname">${esc(players[id].name)}</div></div>`).join(""));
        renderNotes();
        if (wasRevealed === false && got) env.sfx?.("correct");   // my card just got revealed
        wasRevealed = !!got;
      }

      setHtml(q("#gScores"), `<div class="sbh">Scoreboard</div><div class="ps">` + rankPlayers(players).map(([id, p], i) => `<div class="pr${id === me ? " me" : ""}"><b>${i + 1}</b><span>${esc(p.name)}${rev[id] ? ' <i class="g-tick">✓</i>' : ""}</span><em>${p.score}</em></div>`).join("") + `</div>`);
    }

    const offs = [
      onValue(R("players"), s => { players = s.val() || {}; render(); }),
      onValue(R("guess"), s => { S = s.val() || {}; render(); }),
      onValue(R("guessCfg"), s => { cfg = s.val() || {}; render(); }),
    ];
    return () => offs.forEach(f => f());
  },
};
