// Know Me: the player screen (phones, and the "My play area" on the host page), and the "Add a question" form of the lobby.
// mount(el, env) draws into `el` and returns an unmount function. env: the page's common.js exports + { getPid(), sfx? }.
// Answers go to vault/<room>/know/<me>, which only the host page can read; the room only sees THAT somebody answered (know/in/<me>).
import { esc, setHtml, byScore, byNum } from "../ui.js";
import { TOTAL, N, Q_MAX, OPT_MAX, REVEAL, clean, joinOpts, splitOpts, optsReady, textFor, encPick, encSplit, decode } from "./know-logic.js";

const denied = e => /permission.denied/i.test(e?.code + " " + e?.message);
const problem = e => { console.error(e); return denied(e) ? "That could not be saved. If the round is still open, the host needs to publish the new database rules." : "That could not be saved. Check your connection and try again."; };

// ----- the lobby form: a question + up to 4 options. getBy() = the id of the player writing it, or "host" -----
export function questionForm(box, env, getBy) {
  const { R, set, push } = env;
  let sug = {};
  box.innerHTML = `<div class="kn-form"><span class="g-lab">Add your own question</span>
    <textarea class="kn-q" rows="2" maxlength="${Q_MAX}" aria-label="Question" placeholder="What is {name}'s favorite color?"></textarea>
    <div class="kn-tip"><button type="button" class="bad tiny" data-f="name">+ Player's name</button><span class="small">Put {name} where the player's name goes.</span></div>
    <div class="kn-in">${Array.from({ length: N }, (_, i) => `<input maxlength="${OPT_MAX}" aria-label="Option ${i + 1}" placeholder="Option ${i + 1}">`).join("")}</div>
    <p class="small">Options can stay empty: the player who gets the question fills them in.</p>
    <button type="button" data-f="add">Add question</button><p class="small kn-msg" role="status"></p><div class="kn-mine"></div></div>`;
  const q = s => box.querySelector(s), ta = q(".kn-q"), inputs = [...box.querySelectorAll(".kn-in input")], msg = (t, bad) => { q(".kn-msg").textContent = t; q(".kn-msg").classList.toggle("g-err", !!bad); };
  const list = () => setHtml(q(".kn-mine"), Object.entries(sug).filter(([, s]) => s.by === getBy()).map(([id, s]) => `<div class="kn-added"><span>${esc(s.t)}</span><button type="button" class="bad tiny" data-f="del" data-id="${id}" aria-label="Remove this question">✕</button></div>`).join(""));
  box.onclick = async e => {
    const b = e.target.closest("[data-f]"); if (!b || b.disabled) return;
    if (b.dataset.f === "name") { ta.setRangeText("{name}", ta.selectionStart, ta.selectionEnd, "end"); ta.focus(); return; }
    if (b.dataset.f === "del") return set(R("know/sug/" + b.dataset.id), null).catch(x => msg(problem(x), true));
    const t = clean(ta.value, Q_MAX), o = joinOpts(inputs.map(i => i.value)), filled = splitOpts(o).filter(Boolean).map(x => x.toLowerCase());
    if (!t) { msg("Write a question first.", true); ta.focus(); return; }
    if (new Set(filled).size !== filled.length) return msg("Two of the options are the same.", true);
    b.disabled = true;
    try { await push(R("know/sug"), { t, o, by: getBy() }); ta.value = ""; inputs.forEach(i => i.value = ""); msg("Question added ✓"); }
    catch (x) { msg(problem(x), true); }
    b.disabled = false;
  };
  return { update(s) { sug = s || {}; list(); } };
}

export default {
  mount(el, env) {
    const { R, LIB, onValue, set, room } = env;
    let players = {}, S = {}, first = true, form = null, queue = Promise.resolve(), timer = 0;
    let rid = null, saved = null, pts = [0, 0, 0, 0], pick = null, editing = false, err = "", shown = null;   // shown: the rid whose result is on screen
    el.innerHTML = `<div class="g kn"><div class="g-head"></div><div class="kn-body"></div><p class="small g-err kn-err" role="alert"></p><div class="kn-add"></div><div class="g-scores"></div></div>`;
    const q = s => el.querySelector(s), root = q(".kn"), body = q(".kn-body");
    const store = () => `know-${room}-${env.getPid()}`;   // my own answer, so a refreshed phone still shows it (the vault can't be read back)

    function load() {   // a new question (or this page just opened): start clean, or from the answer this phone already sent
      rid = S.rid || null; editing = false; err = ""; pts = [0, 0, 0, 0]; pick = null;
      const mine = decode(localStorage.getItem(store()), rid); saved = mine;
      if (mine?.pts && S.turn === env.getPid()) pts = [...mine.pts];
      if (mine?.pick != null) pick = mine.pick;
    }
    function send(v, before = null) {
      const pid = env.getPid(), r = rid;
      queue = queue.then(async () => {
        await set(LIB("know/" + pid), r + "|" + v); await set(R("know/in/" + pid), r);
        localStorage.setItem(store(), r + "|" + v);
        if (r === rid) { saved = decode(r + "|" + v, r); err = ""; }
      }).catch(e => { if (r === rid) { err = problem(e); if (v[0] === "s") { saved = before; editing = true; } else pick = saved?.pick ?? null; } }).then(render);
    }

    const optRow = (i, name, rest, cls = "") => `<div class="kn-opt k${i}${cls}"><span class="kn-name">${esc(name)}</span>${rest}</div>`;
    function askHtml(me) {
      const about = S.turn === me, name = players[S.turn]?.name || "This player", opts = S.opts?.r === rid ? splitOpts(S.opts.o) : null;
      const head = `<div class="kn-about">${about ? "This one is about you" : "About " + esc(name)}</div><div class="kn-text">${esc(textFor(S.q, name))}</div>`;
      if (!opts) return about
        ? head + `<p class="small">Keep these options, or replace any of them with something that suits you better.</p><div class="kn-in">${splitOpts(S.q?.o).map((o, i) => `<input data-o="${i}" maxlength="${OPT_MAX}" value="${esc(o)}" aria-label="Option ${i + 1}" placeholder="Option ${i + 1}">`).join("")}</div><button data-a="opts" class="kn-main">Use these options</button>`
        : head + `<p class="kn-wait">${esc(name)} is checking the options…</p>`;
      if (!about) return head + `<div class="kn-opts">${opts.map((o, i) => `<button class="kn-opt k${i}${pick === i ? " on" : ""}" data-a="pick" data-i="${i}" aria-pressed="${pick === i}"><span class="kn-name">${esc(o)}</span>${pick === i ? "<b>✓</b>" : ""}</button>`).join("")}</div><p class="kn-wait">${pick == null ? `Which one gets the most points from ${esc(name)}?` : saved?.pick === pick ? "Your pick is in. You can change it until the reveal." : "Saving…"}</p>`;
      const sent = !!saved?.pts || S.in?.[me] === rid;
      if (sent && !editing) return head + `<div class="kn-opts">${opts.map((o, i) => optRow(i, o, `<b>${saved?.pts ? saved.pts[i] : "?"}</b>`)).join("")}</div><p class="kn-wait">Your points are in ✓ Keep them secret.</p><button class="bad tiny" data-a="edit">Change my points</button>`;
      const left = TOTAL - pts.reduce((a, b) => a + b, 0);
      return head + `<p class="small">Share ${TOTAL} points: the more you like it, the more it gets. The others can't see this.</p><div class="kn-left${left ? "" : " ok"}"><b>${left}</b> ${left === 1 ? "point" : "points"} left</div>
        <div class="kn-opts">${opts.map((o, i) => optRow(i, o, `<span class="kn-step"><button data-a="sub" data-i="${i}" aria-label="One point less for ${esc(o)}"${pts[i] ? "" : " disabled"}>−</button><b>${pts[i]}</b><button data-a="inc" data-i="${i}" aria-label="One point more for ${esc(o)}"${left ? "" : " disabled"}>+</button></span>`)).join("")}</div>
        <button data-a="split" class="kn-main"${left ? " disabled" : ""}>Lock in my points</button>`;
    }
    function revealHtml(me) {
      const v = S.reveal || {}, name = players[S.turn]?.name || "This player", head = `<div class="kn-about">About ${S.turn === me ? "you" : esc(name)}</div><div class="kn-text">${esc(textFor(S.q, name))}</div>`;
      if (shown !== rid) return head + `<p class="kn-wait">👀 Look at the big screen</p>`;
      const got = v.gains?.[me];
      return head + `<div class="kn-gain${got ? " ok" : ""}">${got == null ? "No pick, no points" : `+${got}`}</div>${S.turn === me ? `<p class="kn-wait">You get as many points as the best guess.</p>` : ""}<div class="kn-opts">${splitOpts(S.opts?.o).map((o, i) => {
        const who = Object.keys(v.picks || {}).filter(id => v.picks[id] === i && players[id]);
        return optRow(i, o, `<b>${v.pts?.[i] ?? 0}</b><span class="kn-who">${who.map(id => `<span class="g-chip">${esc(players[id].name)}</span>`).join("")}</span>`, v.picks?.[me] === i ? " on" : ""); }).join("")}</div>`;
    }

    function render() {
      const me = env.getPid(), mine = players[me]; if (!mine) return;
      const phase = S.phase || "lobby", waiting = phase === "reveal" && shown !== rid, pt = id => waiting ? S.reveal?.base?.[id] ?? players[id].score : players[id].score;
      setHtml(q(".g-head"), `<span class="who">${esc(mine.name)} · ${pt(me)} pts</span><span class="g-pill">${phase === "lobby" ? "Lobby" : phase === "done" ? "Game over" : "Round " + (S.round || 1)}</span>`);
      // the form stays in the page for the whole lobby, so nobody loses a half-written question
      q(".kn-add").hidden = phase !== "lobby";
      if (phase === "lobby") { form ||= questionForm(q(".kn-add"), env, env.getPid); form.update(S.sug); }
      else if (form) { form = null; q(".kn-add").innerHTML = ""; }

      const n = Object.keys(S.sug || {}).length, rank = Object.entries(players).sort(byScore), place = rank.filter(([, p]) => p.score > mine.score).length + 1;
      const focus = body.contains(document.activeElement) ? document.activeElement.dataset : null, sel = focus?.a && `[data-a="${focus.a}"]${focus.i ? `[data-i="${focus.i}"]` : ""}`;
      const changed = setHtml(body, phase === "lobby" ? `<p>Each round asks one question about one player. They share ${TOTAL} points between 4 options, you pick one, and you get its points.</p><p class="small">${n ? `${n} ${n === 1 ? "question" : "questions"} added so far. ` : ""}The host starts the game.</p>`
        : phase === "done" ? `<div class="kn-gain ok">${place === 1 ? "👑 You won!" : `You finished #${place}`}</div>` : phase === "reveal" ? revealHtml(me) : askHtml(me));
      if (changed && sel) body.querySelector(sel)?.focus({ preventScroll: true });
      if (q(".kn-err").textContent !== err) q(".kn-err").textContent = err;
      const rows = waiting ? Object.entries(players).sort((a, b) => pt(b[0]) - pt(a[0]) || byNum(a, b)) : rank;
      setHtml(q(".g-scores"), `<div class="sbh">Scoreboard</div><div class="ps">${rows.map(([id, p], i) => `<div class="pr${id === me ? " me" : ""}"><b>${i + 1}</b><span>${esc(p.name)}${phase === "ask" && S.in?.[id] === rid ? ' <i class="g-tick">✓</i>' : ""}</span><em>${pt(id)}</em></div>`).join("")}</div>`);
    }

    root.addEventListener("click", async e => {
      const b = e.target.closest("[data-a]"); if (!b || b.disabled || S.phase !== "ask") return;
      const a = b.dataset.a, i = +b.dataset.i;
      if (a === "pick") { if (pick === i && saved?.pick === i) return; pick = i; err = ""; navigator.vibrate?.(30); send(encPick(i)); }
      if (a === "inc" && pts.reduce((x, y) => x + y, 0) < TOTAL) pts[i]++;
      if (a === "sub" && pts[i]) pts[i]--;
      if (a === "edit") editing = true;
      if (a === "split") { const before = saved; editing = false; saved = { pts: [...pts] }; send(encSplit(pts), before); }
      if (a === "opts") {
        const o = joinOpts([...body.querySelectorAll("[data-o]")].map(x => x.value));
        if (!optsReady(o)) err = "Fill in 4 different options.";
        else { b.disabled = true; try { await set(R("know/opts"), { r: rid, o }); err = ""; } catch (x) { err = problem(x); } b.disabled = false; }
      }
      render();
    });

    const offs = [
      onValue(R("players"), s => { players = s.val() || {}; render(); }),
      onValue(R("know"), s => {
        S = s.val() || {};
        if ((S.rid || null) !== rid || first) {
          load();
          if (!first && S.phase === "ask" && S.turn === env.getPid()) { env.sfx?.("round"); navigator.vibrate?.([120, 80, 120]); }   // this one is about me
        }
        if (S.phase === "reveal" && shown !== rid) {   // the result waits until the big screen has shown it (not when this page was only just opened)
          const r = rid, done = () => { if (r !== rid || S.phase !== "reveal") return; shown = r; render(); };
          clearTimeout(timer); if (first) shown = r; else timer = setTimeout(done, REVEAL.scores + 300);
        }
        first = false; render();
      }),
    ];
    return () => { offs.forEach(f => f()); clearTimeout(timer); };
  },
};
