// Guess Who: the host's section of host.html.
//   1) "My play area" (in the page): the same screen the players have, so the host can play too (join with one click)
//   2) the host controls (in the floating bar at the bottom, where the other modes keep theirs): start the game, next round,
//      approve the players who guessed (points = players - guessers before them)
// The host is also a player, so what would spoil their own guess is never shown to them: other players' images before the game
// starts, and the image they themselves are guessing.
import { esc, arr, setHtml, nextNum } from "../ui.js";
import { startGame, pointsFor, readyIds } from "./guess-logic.js";
import phone from "./guess-phone.js";

const thumb = src => src ? `<div class="gframe sm"><img src="${esc(src)}" referrerpolicy="no-referrer" alt="" onerror="this.classList.add('broken')"></div>` : `<div class="gframe sm empty">…</div>`;

export default {
  mount(el, env) {
    const { R, onValue, set, push, runTransaction, get, room } = env;
    let players = {}, S = {}, busy = false, unPhone = null, playing = null;
    el.innerHTML = `<section class="card"><h2>My play area</h2><div id="ghPlay"></div></section>`;
    // the host controls live in host.html's floating bar (#sessDock); if an older host.html has no such element, draw them below the play area instead of crashing
    let ctl = env.dock;
    if (!ctl) { ctl = document.createElement("div"); ctl.className = "card dockses"; el.append(ctl); }
    ctl.hidden = false;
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
        cards = all.map(([id, p]) => `<div class="gh-p${images[id] ? " got" : ""}"><span class="n">${esc(p.name)}</span><span class="small">${images[id] ? "image submitted ✓" : "waiting…"}</span>${images[id] ? `<button class="bad tiny" data-a="clear" data-id="${id}">Clear</button>` : ""}</div>`).join("") || '<p class="small">No players yet. Players scan the QR code.</p>';
      } else {
        const last = Object.entries(rev).sort((a, b) => b[1].rank - a[1].rank)[0]?.[0], next = pointsFor(n, got);
        top = `<span class="g-pill">${phase === "done" ? "Game over" : "Round " + (S.round || 1)}</span><span>Guessed ${got} of ${n}</span>${phase === "playing" ? `<button data-a="next">Next round ▸</button><button class="bad" data-a="end">End game</button>` : ""}`;
        cards = order.map(id => { const r = rev[id], me = id === mine;
          return `<div class="gh-p${r ? " got" : ""}${me ? " me" : ""}">` + (me ? `<div class="gframe sm empty">?</div>` : thumb(images[assign[id]])) +
            `<div class="gh-info"><span class="n">${nameOf(id)}${me ? " (you)" : ""}</span><span class="small">${me ? "your image stays hidden" : "guessing " + nameOf(assign[id]) + "'s image"}</span></div>` + (r
              ? `<b class="gh-ok">✓ #${r.rank} · +${r.pts}</b>${id === last ? `<button class="bad tiny" data-a="undo" data-id="${id}">Undo</button>` : ""}`
              : `<button class="good" data-a="approve" data-id="${id}">Approve · +${next}</button>`) + `</div>`; }).join("");
      }
      setHtml(ctl, `<div class="gh-top"><h2>Guess Who</h2>${top}<span class="gh-gap"></span><button class="bad tiny" data-a="reset" title="Clears the images and the game. Scores stay (use New game to clear them).">Reset game</button></div><div class="gh-grid">${cards}</div>`);
    }

    ctl.onclick = async e => {
      const b = e.target.closest("button"); if (!b || b.disabled) return;
      const a = b.dataset.a, id = b.dataset.id, rev = S.revealed || {}, round = S.round || 1;
      if (a === "start") {
        const g = startGame(players, (await get(R("guess/images"))).val() || {});   // the live list, not the page's copy
        if (!g) return alert("At least 2 players need to submit an image.");
        const out = Object.keys(players).length - g.order.length;
        if (out && !confirm(`${out} player(s) have not submitted an image and will sit this game out. Start anyway?`)) return;
        await set(R("guess/order"), g.order); await set(R("guess/assign"), g.assign); await set(R("guess/n"), g.n);
        await set(R("guess/round"), 1); await set(R("guess/revealed"), null); await set(R("guess/phase"), "playing");
      }
      if (a === "next") set(R("guess/round"), round + 1);
      if (a === "end") set(R("guess/phase"), "done");
      if (a === "clear") set(R(`guess/images/${id}`), null);
      if (a === "reset" && confirm("Reset the whole Guess Who game? Images and guesses are cleared (scores stay).")) set(R("guess"), null);
      // approvals read the CURRENT guesses from the database first, so two quick clicks can never hand out the same points
      if (a === "approve" && !busy) {
        busy = true;
        try {
          const now = (await get(R("guess/revealed"))).val() || {};
          if (!now[id]) {
            const got = Object.keys(now).length, n = S.n || arr(S.order).length, pts = pointsFor(n, got);
            await set(R(`guess/revealed/${id}`), { rank: got + 1, pts, t: Date.now() });
            await runTransaction(R(`players/${id}/score`), v => (v || 0) + pts);
            if (got + 1 >= n) await set(R("guess/phase"), "done");
          }
        } finally { busy = false; }
      }
      if (a === "undo" && !busy) {
        busy = true;
        try {
          const rec = ((await get(R("guess/revealed"))).val() || {})[id];
          if (rec) {
            await set(R(`guess/revealed/${id}`), null);
            await runTransaction(R(`players/${id}/score`), v => (v || 0) - rec.pts);
            if (S.phase === "done") await set(R("guess/phase"), "playing");
          }
        } finally { busy = false; }
      }
    };

    const offs = [onValue(R("players"), s => { players = s.val() || {}; syncPlay(); render(); }), onValue(R("guess"), s => { S = s.val() || {}; render(); })];
    return () => { offs.forEach(f => f()); unPhone?.(); ctl.innerHTML = ""; ctl._html = ""; ctl.hidden = true; };
  },
};
