// Know Me: the host's section of host.html.
//   1) "My play area" (in the page): the same screen the players have, so the host can play too, and the "Add a question" form
//   2) the host controls, in the floating bar: start, another question / player, reveal, next round, end
// The host may be playing, so nothing here shows what anybody answered before the reveal.
// This page is the only one that can read the answers, so it also works out the points.
import { esc, setHtml, nextNum, byNum } from "../ui.js";
import { openRound, nextTurn, turnsOf, fairLap, score, textFor, optsReady } from "./know-logic.js";
import phone, { questionForm } from "./know-phone.js";

export default {
  mount(el, env) {
    const { R, LIB, onValue, set, push, runTransaction, get, room } = env;
    let players = {}, S = {}, playing = null, unPhone = null, form = null, queue = Promise.resolve();
    el.innerHTML = `<section class="card"><h2>My play area</h2><div id="khPlay"></div></section>`;
    let ctl = env.dock;
    if (!ctl) { ctl = document.createElement("div"); ctl.className = "card dockses"; el.append(ctl); }
    ctl.hidden = false; ctl.innerHTML = `<div class="gh-top"></div><div class="kh-q"></div><div class="kh-list"></div>`;
    const c = s => ctl.querySelector(s), playBox = el.querySelector("#khPlay"), key = "pid-" + room;   // same key as play.html
    const getPid = () => localStorage.getItem(key);

    // ----- the host as a player -----
    function syncPlay() {
      const has = !!players[getPid()];
      if (has !== playing) {
        playing = has; unPhone?.(); unPhone = null; form = null; playBox.innerHTML = "";
        if (has) { unPhone = phone.mount(playBox, { ...env, getPid }); return; }
        playBox.innerHTML = `<p class="small">Want to play too? Join as a player and you will get your own screen here.</p><div class="row"><input id="khName" class="grow" placeholder="Your name" maxlength="20"><button id="khJoin">Join as a player</button></div><div id="khForm"></div>`;
        const join = () => {
          const name = playBox.querySelector("#khName").value.trim(); if (!name) return;
          const p = push(R("players"), { name, num: nextNum(players), score: 0, team: null });
          localStorage.setItem(key, p.key); playing = null; syncPlay();
        };
        playBox.querySelector("#khJoin").onclick = join; playBox.querySelector("#khName").onkeydown = e => { if (e.key === "Enter") join(); };
      }
      if (has) return;
      // a host who only hosts can add questions too
      const box = playBox.querySelector("#khForm"); box.hidden = !!S.phase;
      if (!S.phase) { form ||= questionForm(box, env, () => "host"); form.update(S.sug); }
    }

    // ----- host controls -----
    function render() {
      const phase = S.phase || "lobby", all = Object.entries(players).sort(byNum), name = id => esc(players[id]?.name || "?");
      const isIn = id => S.in?.[id] === S.rid, others = all.filter(([id]) => id !== S.turn), got = others.filter(([id]) => isIn(id)).length, here = !!players[S.turn], opts = S.opts?.r === S.rid;
      const btn = (a, t, cls = "", off = false) => `<button data-a="${a}" class="${cls}"${off ? " disabled" : ""}>${t}</button>`;
      let top = "", mid = "", list = "";
      if (phase === "lobby") {
        const sug = Object.entries(S.sug || {});
        top = `<span class="g-pill">Lobby</span><span>${all.length} ${all.length === 1 ? "player" : "players"}${all.length < 2 ? " (at least 2 needed)" : ""}</span>${btn("start", "Start game", "", all.length < 2)}`;
        mid = `<p class="small">${sug.length ? "Added questions are asked first, then the built-in ones:" : "Everyone can add questions now, before the game starts. The built-in ones are ready to go."}</p>`;
        list = sug.map(([id, s]) => `<div class="gh-p"><div class="gh-info"><span class="n">${esc(s.t)}</span><span class="small">by ${s.by === "host" ? "the host" : name(s.by)}</span></div><button class="bad tiny" data-a="del" data-id="${id}" aria-label="Remove this question">✕</button></div>`).join("");
      } else if (phase === "ask") {
        const ready = here && isIn(S.turn) && got > 0;
        top = `<span class="g-pill">Round ${S.round || 1}</span><label class="chip"><span>About</span><select data-a="turn">${here ? "" : "<option selected>(left the game)</option>"}${all.map(([id, p]) => `<option value="${id}"${id === S.turn ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>`
          + btn("reveal", `Reveal (${got} of ${others.length} picked)`, "good", !ready) + btn("swap", "Another question", "bad") + (!opts && optsReady(S.q?.o) ? btn("force", "Use the suggested options", "bad") : "") + btn("end", "End game", "bad");
        mid = `<p class="clue">${esc(textFor(S.q, players[S.turn]?.name))}</p><p class="small">${!here ? "This player left. Choose somebody else in the list." : !opts ? `Waiting for ${name(S.turn)} to accept or replace the options.` : !isIn(S.turn) ? `Waiting for ${name(S.turn)} to share the points.` : got < others.length ? "Waiting for the last picks. You can reveal without them." : "Everybody is ready."}</p>`;
        list = opts ? all.map(([id, p]) => `<span class="g-chip${isIn(id) ? " ok" : ""}">${isIn(id) ? "✓" : "…"} ${esc(p.name)}</span>`).join("") : "";
      } else if (phase === "reveal") {
        const lap = fairLap(players, S.turns), next = nextTurn(players, S.turns);
        top = `<span class="g-pill">Round ${S.round || 1}</span>${btn("next", `Next round: ${name(next)} ▸`, "", all.length < 2)}${btn("end", "End game", "bad")}`;
        mid = `<p class="small">${lap ? `Everybody has had ${lap} ${lap === 1 ? "turn" : "turns"}: a fair moment to end the game.` : "Not everybody has had the same number of turns yet."}</p>`;
      } else top = `<span class="g-pill">Game over</span>${btn("again", "Play again")}`;
      setHtml(c(".gh-top"), `<h2>Know Me</h2>${top}<span class="gh-gap"></span><button class="bad tiny" data-a="reset" title="Back to an empty lobby. Scores stay (use New game to clear them).">Reset game</button>`);
      setHtml(c(".kh-q"), mid); setHtml(c(".kh-list"), list);
      c(".kh-list").classList.toggle("gh-grid", phase === "lobby");
    }

    // every change starts from the LIVE state and is written in one step; fn returns the new state, or undefined to leave it alone
    const change = fn => runTransaction(R("know"), cur => fn(cur || {}));
    const inTurn = job => { queue = queue.then(job).catch(e => { console.error(e); alert("That did not work: " + e.message); }); };
    const open = (from, o) => { const rid = S.rid; inTurn(() => change(cur => (cur.phase || "lobby") === from && (from !== "ask" || cur.rid === rid) ? openRound(cur, players, o) : undefined)); };

    async function reveal(rid) {
      const answers = (await get(LIB("know"))).val() || {}, turn = S.turn, res = S.rid === rid ? score(turn, rid, players, answers) : null;
      if (!res) return;
      const done = await change(cur => cur.phase === "ask" && cur.rid === rid
        ? { ...cur, phase: "reveal", reveal: res, turns: { ...turnsOf(players, cur.turns), [turn]: turnsOf(players, cur.turns)[turn] + 1 } } : undefined);
      if (!done.committed) return;   // already revealed (a double click, or another host page): the points are given once
      await Promise.all(Object.entries(res.gains).filter(([, d]) => d).map(([id, d]) => runTransaction(R(`players/${id}/score`), v => (v || 0) + d)));
    }

    ctl.onclick = e => {
      const b = e.target.closest("button"); if (!b || b.disabled) return;
      const a = b.dataset.a, rid = S.rid;
      if (a === "start") open("lobby");
      if (a === "swap") open("ask", { turn: S.turn });
      if (a === "next") open("reveal");
      if (a === "force") inTurn(() => change(cur => cur.phase === "ask" && cur.rid === rid && !cur.opts ? { ...cur, opts: { r: rid, o: cur.q.o } } : undefined));
      if (a === "reveal") {
        const miss = Object.keys(players).filter(id => id !== S.turn && S.in?.[id] !== rid).length;
        if (miss && !confirm(`${miss} ${miss === 1 ? "player has" : "players have"} not picked yet and will get no points. Reveal anyway?`)) return;
        inTurn(() => reveal(rid));
      }
      if (a === "end" && (S.phase !== "ask" || confirm("End the game now? The open question gives no points."))) inTurn(() => change(cur => cur.phase ? { ...cur, phase: "done" } : undefined));
      if (a === "again") inTurn(() => change(cur => ({ sug: cur.sug ?? null, used: cur.used ?? null })));   // questions already asked are not asked again
      if (a === "del") set(R("know/sug/" + b.dataset.id), null);
      if (a === "reset" && confirm("Reset the whole Know Me game? The rounds and the questions people added are cleared (scores stay).")) inTurn(async () => { await set(R("know"), null); await set(LIB("know"), null); });
    };
    ctl.onchange = e => { if (e.target.dataset.a === "turn" && players[e.target.value]) open("ask", { turn: e.target.value, keep: true }); };

    const offs = [onValue(R("players"), s => { players = s.val() || {}; syncPlay(); render(); }), onValue(R("know"), s => { S = s.val() || {}; syncPlay(); render(); })];
    return () => { offs.forEach(f => f()); unPhone?.(); ctl.onclick = ctl.onchange = null; ctl.innerHTML = ""; ctl.hidden = true; };
  },
};
