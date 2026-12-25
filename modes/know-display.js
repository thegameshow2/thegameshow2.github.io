// Know Me: the big screen. Lobby, the question with who has answered, the reveal (who picked what, then the points, then the scores), the final ranking.
import { esc, arr, setHtml, byNum, teamTotals, dot } from "../ui.js";
import { TOTAL, N, REVEAL, splitOpts, textFor } from "./know-logic.js";

const END = N + 2;   // reveal steps: 0 nothing yet, 1 who picked what, 2..5 the points of one more option (lowest first), 6 the scores

export default {
  mount(el, env) {
    const { R, onValue } = env;
    let players = {}, S = {}, teams = {}, teamsOn = false, first = true, rid = null, phase = "lobby", step = END, timers = [];
    el.innerHTML = `<div class="gd kd"><div class="gd-head"></div><div class="kd-cols"><div class="kd-main"></div><div class="kd-side"></div></div></div>`;
    const q = s => el.querySelector(s), stop = () => { timers.forEach(clearTimeout); timers = []; };

    function runReveal() {
      stop(); step = 0;
      const at = (ms, n, sound) => timers.push(setTimeout(() => { step = n; render(); env.sfx?.(...sound); }, ms));
      at(REVEAL.names, 1, ["swoosh"]);
      for (let i = 0; i < N; i++) at(REVEAL.first + i * REVEAL.step, i + 2, i === N - 1 ? ["reveal"] : ["tick", true, i / N]);
      at(REVEAL.scores, END, ["correct"]);
    }

    function options() {
      const v = S.phase === "reveal" ? S.reveal : null, given = arr(v?.pts), order = v ? [0, 1, 2, 3].sort((a, b) => given[a] - given[b] || a - b) : [], top = Math.max(0, ...given);
      return `<div class="kd-opts">${splitOpts(S.opts?.o).map((o, i) => {
        const at = order.indexOf(i) + 2, open = v && step >= at, pts = given[i] ?? 0;
        const who = v && step >= 1 ? Object.keys(v.picks || {}).filter(id => v.picks[id] === i && players[id]) : [];
        return `<div class="kn-opt kd-opt k${i}${open && step >= END && pts === top ? " best" : ""}">${open ? `<i class="kd-bar${step === at ? " go" : ""}" style="--w:${pts / TOTAL * 100}%"></i>` : ""}<span class="kn-name">${esc(o)}</span><span class="kn-who">${who.map(id => `<span class="g-chip${step === 1 ? " in" : ""}">${esc(players[id].name)}</span>`).join("")}</span>${open ? `<b>${pts}</b>` : ""}</div>`;
      }).join("")}</div>`;
    }

    function render() {
      const ph = S.phase || "lobby", all = Object.entries(players).sort(byNum), name = players[S.turn]?.name || "?", opts = S.opts?.r === S.rid && S.rid, n = Object.keys(S.sug || {}).length;
      setHtml(q(".gd-head"), `<h1>Know Me</h1><span class="g-pill">${ph === "lobby" ? "Lobby" : ph === "done" ? "Game over" : "Round " + (S.round || 1)}</span>`);
      const anim = ph === "reveal" && step < END, pt = id => anim ? S.reveal?.base?.[id] ?? players[id].score : players[id].score;
      const rank = [...all].sort((a, b) => pt(b[0]) - pt(a[0]) || byNum(a, b)), best = rank.length ? pt(rank[0][0]) : 0, gain = ph === "reveal" && step >= END ? S.reveal?.gains || {} : {};
      const place = id => rank.filter(([x]) => pt(x) > pt(id)).length + 1;
      const rows = rank.map(([id, p]) => { const won = ph === "done" && pt(id) === best; return `<div class="gd-row${won ? " first" : ""}"><b class="gd-rk">${won ? "👑" : place(id)}</b><span class="n"><span data-pid="${id}">${teamsOn ? dot(teams, p) : ""}${esc(p.name)}</span></span>${gain[id] != null ? `<span class="gd-tag">+${gain[id]}</span>` : ""}<span class="s">${pt(id)}</span></div>`; }).join("");
      const shown = Object.fromEntries(all.map(([id, p]) => [id, { ...p, score: pt(id) }]));
      const teamRows = teamsOn ? teamTotals(shown, teams).map((r, i) => `<div class="gd-row"><b class="gd-rk">${i + 1}</b><span class="n"><i class="dot" style="background:${esc(r.t.color)}"></i>${esc(r.t.name)}</span><span class="s">${r.score}</span></div>`).join("") : "";
      const board = `${teamRows ? `<div class="sbh">Teams</div><div class="gd-board">${teamRows}</div><div class="sbh">Players</div>` : ""}<div class="gd-board">${rows}</div>`;

      let main;
      if (ph === "lobby") main = `<div class="gd-lobby"><div class="gd-big">How well do you know each other?</div><p class="kd-how">One player shares ${TOTAL} points between 4 options. Everyone else picks one and gets its points.</p><div class="g-ready big">${all.map(([id, p]) => `<span class="g-chip ok" data-pid="${id}">${esc(p.name)}</span>`).join("")}</div><p class="kd-how">${n ? `${n} ${n === 1 ? "question" : "questions"} added. ` : ""}Scan the QR code to join, then add your own questions.</p></div>`;
      else if (ph === "done") main = board;
      else main = `<div class="kn-about">About ${esc(name)}</div><div class="kd-q">${esc(textFor(S.q, name))}</div>` + (!opts ? `<p class="kd-how">${esc(name)} is checking the options…</p>` : options()
        + (ph === "ask" ? `<div class="g-ready big">${all.map(([id, p]) => `<span class="g-chip${S.in?.[id] === S.rid ? " ok" : ""}">${S.in?.[id] === S.rid ? "✓" : "…"} ${esc(p.name)}</span>`).join("")}</div>`
          : step >= END ? `<p class="kd-how">${esc(name)} gets +${S.reveal?.best ?? 0}, the same as the best guess.</p>` : ""));
      q(".kd-cols").classList.toggle("one", ph === "lobby" || ph === "done");
      setHtml(q(".kd-main"), main); setHtml(q(".kd-side"), ph === "ask" || ph === "reveal" ? board : "");
    }

    const offs = [
      onValue(R("teams"), s => { teams = s.val() || {}; render(); }),
      onValue(R("teamsOn"), s => { teamsOn = !!s.val(); render(); }),
      onValue(R("players"), s => { players = s.val() || {}; render(); }),
      onValue(R("know"), s => {
        S = s.val() || {};
        const now = S.phase || "lobby", fresh = now !== phase || (S.rid || null) !== rid;
        if (fresh) {
          stop(); step = END;                                    // a page opened in the middle of a round shows it as it is, without the show
          if (!first && now === "reveal") runReveal();
          if (!first && now === "ask") env.sfx?.("round");
          if (!first && now === "done") env.sfx?.("win");
        }
        phase = now; rid = S.rid || null; first = false; render();
      }),
    ];
    return () => { stop(); offs.forEach(f => f()); };
  },
};
