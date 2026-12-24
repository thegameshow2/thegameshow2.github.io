// Guess Who: the host's section of host.html.
//   1) "My play area" (in the page): the same screen the players have, so the host can play too (join with one click)
//   2) the host controls (subject, what players may submit, (in the floating bar at the bottom, where the other modes keep theirs): start the game, next round,
//      approve the players who guessed (points = players - earlier rounds with a guess; same round = same points)
// The host is also a player, so what would spoil their own guess is never shown to them: other players' images before the game
// starts, and the image they themselves are guessing.
import { esc, arr, setHtml, nextNum } from "../ui.js";
import { startGame, standing, readyIds, face, isUpload } from "./guess-logic.js";
import phone from "./guess-phone.js";

const thumb = src => src ? `<div class="gframe sm">${face(src)}</div>` : `<div class="gframe sm empty">…</div>`;
const HOUR = 3600e3;
const ALLOW = [["both", "Images + text"], ["images", "Images only"], ["text", "Text only"]];

// Photos uploaded from phones are stored inside the game, so they are deleted: when the game is reset (Reset game, New game,
// Load board), 1 hour after the game ends, and in any case 3 hours after they were uploaded. This runs while a host page has
// Guess Who open: the current room every few minutes, every room once when the page opens (old, forgotten rooms included).
function expired(g, pid, now) { return isUpload(g?.images?.[pid]) && ((g.doneAt && now - g.doneAt > HOUR) || now - (g.upAt?.[pid] || 0) > 3 * HOUR); }
async function sweep(env, rooms) {
  const { ref, db, set } = env, now = Date.now();
  for (const [rm, g] of rooms) for (const pid of Object.keys(g?.images || {})) if (expired(g, pid, now)) {
    await set(ref(db, `rooms/${rm}/guess/images/${pid}`), null); await set(ref(db, `rooms/${rm}/guess/upAt/${pid}`), null);
  }
}

export default {
  mount(el, env) {
    const { R, onValue, set, push, runTransaction, get, room } = env;
    let players = {}, S = {}, cfg = {}, queue = Promise.resolve(), unPhone = null, playing = null;
    el.innerHTML = `<section class="card"><h2>My play area</h2><div id="ghPlay"></div></section>`;
    // the host controls live in host.html's floating bar (#sessDock); if an older host.html has no such element, draw them below the play area instead of crashing
    let ctl = env.dock;
    if (!ctl) { ctl = document.createElement("div"); ctl.className = "card dockses"; el.append(ctl); }
    ctl.hidden = false;
    // the settings row is drawn once (typing in it must not be interrupted by redraws); the rest is redrawn on every change
    ctl.innerHTML = `<div class="gh-cfg"><h2>Guess Who</h2><label class="chip gh-subj"><span>Subject</span><input id="ghSubj" maxlength="60" placeholder="e.g. Movie characters (shown on every screen)"></label><span id="ghAllow" class="gh-seg" title="What players may submit"><span class="small">Players submit:</span>${ALLOW.map(([k, t]) => `<button class="tiny" data-allow="${k}">${t}</button>`).join("")}</span></div><div id="ghDyn"></div>`;
    const dyn = ctl.querySelector("#ghDyn"), subj = ctl.querySelector("#ghSubj");
    const saveSubj = () => set(R("guessCfg/subject"), subj.value.trim() || null);
    subj.onchange = saveSubj; subj.onkeydown = e => { if (e.key === "Enter") subj.blur(); };
    const playBox = el.querySelector("#ghPlay"), key = "pid-" + room;   // same key as play.html, so this browser remembers who the host is
    const getPid = () => localStorage.getItem(key);

    // ----- the host as a player -----
    function syncPlay() {
      const has = !!players[getPid()];
      if (has === playing) return;
      playing = has; unPhone?.(); unPhone = null;
      if (has) { playBox.innerHTML = ""; unPhone = phone.mount(playBox, { ...env, getPid }); return; }
      playBox.innerHTML = `<p class="small">Want to play too? Join as a player: you will get your own screen here, and you approve your own guess like everyone else's.</p><div class="row"><input id="ghName" class="grow" placeholder="Your name" maxlength="20"><button id="ghJoin">Join as a player</button></div>`;
      const join = () => {
        const name = playBox.querySelector("#ghName").value.trim(); if (!name) return;
        const p = push(R("players"), { name, num: nextNum(players), score: 0, team: null });
        localStorage.setItem(key, p.key); playing = null; syncPlay();
      };
      playBox.querySelector("#ghJoin").onclick = join; playBox.querySelector("#ghName").onkeydown = e => { if (e.key === "Enter") join(); };
    }

    // ----- host controls -----
    function render() {
      const phase = S.phase || "lobby", images = S.images || {}, assign = S.assign || {}, rev = S.revealed || {}, mine = getPid();
      const order = arr(S.order).filter(id => players[id]), n = S.n || order.length, got = Object.keys(rev).length;
      const nameOf = id => esc(players[id]?.name || "?");
      let top, cards;
      if (phase === "lobby") {
        const all = Object.entries(players).sort((a, b) => a[1].num - b[1].num), ready = readyIds(players, images).length;
        top = `<span class="g-pill">Lobby</span><span>${ready} of ${all.length} players ready</span><button data-a="start"${ready < 2 ? " disabled" : ""}>Start game (${ready} playing)</button>`;
        // other players' images stay hidden from the host (who is playing too): only whether they have submitted
        cards = all.map(([id, p]) => `<div class="gh-p${images[id] ? " got" : ""}"><span class="n">${esc(p.name)}</span><span class="small">${images[id] ? "pick submitted ✓" : "waiting…"}</span>${images[id] ? `<button class="bad tiny" data-a="clear" data-id="${id}">Clear</button>` : ""}</div>`).join("") || '<p class="small">No players yet. Players scan the QR code.</p>';
      } else {
        const last = Object.entries(rev).sort((a, b) => (b[1].t || 0) - (a[1].t || 0))[0]?.[0], next = standing(n, rev, S.round || 1).pts;
        top = `<span class="g-pill">${phase === "done" ? "Game over" : "Round " + (S.round || 1)}</span><span>Guessed ${got} of ${n}</span>${phase === "playing" ? `<button data-a="next">Next round ▸</button><button class="bad" data-a="end">End game</button>` : ""}`;
        cards = order.map(id => { const r = rev[id], me = id === mine;
          return `<div class="gh-p${r ? " got" : ""}${me ? " me" : ""}">` + (me ? `<div class="gframe sm empty">?</div>` : thumb(images[assign[id]])) +
            `<div class="gh-info"><span class="n">${nameOf(id)}${me ? " (you)" : ""}</span><span class="small">${me ? "your image stays hidden" : "guessing " + nameOf(assign[id]) + "'s image"}</span></div>` + (r
              ? `<b class="gh-ok">✓ #${r.rank} · +${r.pts}</b>${id === last ? `<button class="bad tiny" data-a="undo" data-id="${id}">Undo</button>` : ""}`
              : `<button class="good" data-a="approve" data-id="${id}">Approve · +${next}</button>`) + `</div>`; }).join("");
      }
      if (document.activeElement !== subj && subj.value !== (cfg.subject || "")) subj.value = cfg.subject || "";
      ctl.querySelector("#ghAllow").hidden = phase !== "lobby";   // what players may submit only matters before the game starts
      ctl.querySelectorAll("[data-allow]").forEach(b => b.classList.toggle("on", b.dataset.allow === (cfg.allow || "both")));
      setHtml(dyn, `<div class="gh-top">${top}<span class="gh-gap"></span><button class="bad tiny" data-a="reset" title="Clears the images and the game. Scores stay (use New game to clear them).">Reset game</button></div><div class="gh-grid">${cards}</div>`);
    }

    ctl.onclick = async e => {
      const b = e.target.closest("button"); if (!b || b.disabled) return;
      if (b.dataset.allow) return set(R("guessCfg/allow"), b.dataset.allow === "both" ? null : b.dataset.allow);
      const a = b.dataset.a, id = b.dataset.id, rev = S.revealed || {}, round = S.round || 1;
      if (a === "start") {
        const g = startGame(players, (await get(R("guess/images"))).val() || {});   // the live list, not the page's copy
        if (!g) return alert("At least 2 players need to submit an image.");
        const out = Object.keys(players).length - g.order.length;
        if (out && !confirm(`${out} player(s) have not submitted an image and will sit this game out. Start anyway?`)) return;
        await set(R("guess/order"), g.order); await set(R("guess/assign"), g.assign); await set(R("guess/n"), g.n);
        await set(R("guess/round"), 1); await set(R("guess/revealed"), null); await set(R("guess/notes"), null); await set(R("guess/doneAt"), null);
        await set(R("guess/gid"), Date.now()); await set(R("guess/phase"), "playing");   // gid: a new game id, so every screen starts it clean
      }
      if (a === "next") set(R("guess/round"), round + 1);
      if (a === "end") { set(R("guess/doneAt"), Date.now()); set(R("guess/phase"), "done"); }
      if (a === "clear") set(R(`guess/images/${id}`), null);
      if (a === "reset" && confirm("Reset the whole Guess Who game? Picks, uploaded photos, notes and guesses are cleared (scores and the subject stay).")) set(R("guess"), null);
      // approvals and undos run one after the other and read the CURRENT guesses from the database first, so quick clicks are all counted, once each
      if (a === "approve") inTurn(async () => {
        const now = (await get(R("guess/revealed"))).val() || {};
        if (now[id]) return;
        const n = S.n || arr(S.order).length, { rank, pts } = standing(n, now, round);
        await set(R(`guess/revealed/${id}`), { rank, pts, round, t: Date.now() });
        await runTransaction(R(`players/${id}/score`), v => (v || 0) + pts);
        if (Object.keys(now).length + 1 >= n) { await set(R("guess/doneAt"), Date.now()); await set(R("guess/phase"), "done"); }
      });
      if (a === "undo") inTurn(async () => {
        const rec = ((await get(R("guess/revealed"))).val() || {})[id];
        if (!rec) return;
        await set(R(`guess/revealed/${id}`), null);
        await runTransaction(R(`players/${id}/score`), v => (v || 0) - rec.pts);
        if (S.phase === "done") { await set(R("guess/doneAt"), null); await set(R("guess/phase"), "playing"); }
      });
    };
    const inTurn = job => { queue = queue.then(job).catch(e => console.error(e)); };

    const offs = [onValue(R("players"), s => { players = s.val() || {}; syncPlay(); render(); }), onValue(R("guess"), s => { S = s.val() || {}; render(); }), onValue(R("guessCfg"), s => { cfg = s.val() || {}; render(); })];
    // uploaded photos: clean every room once now, then this room every 5 minutes
    get(env.ref(env.db, "rooms")).then(s => sweep(env, Object.entries(s.val() || {}).map(([k, r]) => [k, r?.guess]))).catch(e => console.warn("Photo clean-up skipped:", e.message));
    const tick = setInterval(() => sweep(env, [[room, S]]).catch(() => {}), 5 * 60e3);
    return () => { offs.forEach(f => f()); clearInterval(tick); unPhone?.(); ctl.innerHTML = ""; ctl._html = ""; ctl.hidden = true; };
  },
};
