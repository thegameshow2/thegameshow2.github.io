// Guess Who: the big screen. The images stay hidden (everybody is looking at this screen), so it shows what is safe and fun:
// who is ready in the lobby, the round, a big scoreboard, and a wall of the players who already guessed,
// with a pop-up celebration each time the host approves a guess.
import { esc, arr, setHtml } from "../ui.js";
import { rankPlayers, readyIds, face, isText, textOf } from "./guess-logic.js";

export default {
  mount(el, env) {
    const { R, onValue } = env;
    let players = {}, S = {}, cfg = {}, seen = null, gid = null, round = 0, queue = [], busy = false;
    el.innerHTML = `<div class="gd"><div id="gdHead" class="gd-head"></div><div id="gdBody"></div></div><div id="gdPop" class="flash gd-pop"></div>`;
    const q = s => el.querySelector(s);

    function celebrate() {
      if (busy || !queue.length) return;
      busy = true;
      const [id, r] = queue.shift(), pop = q("#gdPop"), src = (S.images || {})[(S.assign || {})[id]], owner = players[(S.assign || {})[id]]?.name;
      pop.innerHTML = `<div class="gd-popimg">${!src ? "" : isText(src) ? `<div class="gd-poptext">${esc(textOf(src))}</div>` : face(src)}</div><b>${esc(players[id]?.name || "Someone")} GOT IT!</b><div class="who"><span class="nm">${owner ? "It was " + esc(owner) + "'s pick" : ""}</span><span class="sc ok">+${r.pts}</span></div>`;
      pop.className = "flash gd-pop show ok"; env.sfx?.("correct");
      setTimeout(() => { pop.className = "flash gd-pop out ok"; setTimeout(() => { pop.className = "flash gd-pop"; busy = false; celebrate(); }, 700); }, 4500);
    }

    function render() {
      const phase = S.phase || "lobby", images = S.images || {}, assign = S.assign || {}, rev = S.revealed || {};
      const order = arr(S.order).filter(id => players[id]), n = S.n || order.length, got = Object.keys(rev).length;
      const subj = (cfg.subject || "").trim();
      setHtml(q("#gdHead"), `<h1>Guess Who</h1>` + (subj ? `<div class="g-subject big"><span>Subject</span><b>${esc(subj)}</b></div>` : "") + (phase === "lobby" ? `<span class="g-pill">Lobby</span>` : `<span class="g-pill">${phase === "done" ? "Game over" : "Round " + (S.round || 1)}</span><span class="g-pill">Guessed ${got} / ${n}</span>`));
      if (phase === "lobby") {
        const all = Object.entries(players).sort((a, b) => a[1].num - b[1].num), ready = readyIds(players, images).length;
        setHtml(q("#gdBody"), `<div class="gd-lobby"><div class="gd-big">Waiting for everyone's image</div><div class="gd-count"><b>${ready}</b> / ${all.length} ready</div><div class="g-ready big">${all.map(([id, p]) => `<span class="g-chip${images[id] ? " ok" : ""}" data-pid="${id}">${images[id] ? "✓" : "…"} ${esc(p.name)}</span>`).join("")}</div><div class="small">Scan the QR code to join, then submit ${cfg.allow === "text" ? "a name, word or phrase" : cfg.allow === "images" ? "an image (a link or a photo)" : "an image or a text"}.</div></div>`);
        return;
      }
      const board = rankPlayers(players).map(([id, p], i) => `<div class="gd-row${i === 0 && phase === "done" ? " first" : ""}"><b class="gd-rk">${i === 0 && phase === "done" ? "👑" : i + 1}</b><span class="n"><span data-pid="${id}">${esc(p.name)}</span></span>${rev[id] ? `<span class="gd-tag">✓ #${rev[id].rank}</span>` : ""}<span class="s">${p.score}</span></div>`).join("");
      const wall = Object.entries(rev).sort((a, b) => a[1].rank - b[1].rank).map(([id, r]) => `<div class="gcard done" style="--cw:clamp(96px,9vw,150px)"><div class="gframe">${face(images[assign[id]])}<span class="g-badge">#${r.rank} · +${r.pts}</span></div><div class="gname">${esc(players[id]?.name || "?")}</div><div class="gsub">${esc(players[assign[id]]?.name || "")}'s pick</div></div>`).join("");
      setHtml(q("#gdBody"), `<div class="gd-cols"><div class="gd-board">${board || '<p class="small">No players yet.</p>'}</div><div class="gd-wall"><div class="sbh">Guessed</div><div class="gd-cards">${wall || '<p class="small">Nobody has guessed yet.</p>'}</div></div></div>`);
    }

    const offs = [
      onValue(R("guessCfg"), s => { cfg = s.val() || {}; render(); }),
      onValue(R("players"), s => { players = s.val() || {}; render(); }),
      onValue(R("guess"), s => {
        S = s.val() || {};
        if ((S.gid || null) !== gid) { if (seen) seen = new Set(); gid = S.gid || null; }   // a new game: the same players can be celebrated again
        const now = S.phase === "playing" ? S.round || 1 : 0;
        if (seen && round && now > round) env.sfx?.("round");                       // the host started the next round
        round = now;
        const keys = Object.keys(S.revealed || {});
        if (seen === null) seen = new Set(keys);                                    // whatever was already revealed when the page opened: no celebration
        else keys.filter(k => !seen.has(k)).forEach(k => { seen.add(k); queue.push([k, S.revealed[k]]); });
        render(); celebrate();
      }),
    ];
    return () => offs.forEach(f => f());
  },
};
