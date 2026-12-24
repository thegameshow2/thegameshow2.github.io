// The "scenes" every screen can play: 3-2-1 count-in, answer timer, TIME OUT, CORRECT/WRONG with the score counting,
// and the leaderboard. Used by the big screen (index.html) and by the phones (play.html), so they always match.
// Pure DOM + the CSS classes in style.css. No Firebase here: the pages feed it data.
import { esc, arr, sleep, dot, COUNT_STEP } from "./ui.js";

// ===== TIMINGS (milliseconds): edit these numbers to tune the animations (big screen and phones) =====
export const TIME = {
  countStep: COUNT_STEP, // each number of the 3-2-1 countdown (change it in ui.js: the host's buzzer delay follows it)
  overlay: 500,       // clue panel fading in / out
  popIn: 550,         // CORRECT/WRONG and leaderboard screens popping in
  fade: 700,          // fade-out and the crossfade between screens
  resultHold0: 1100,  // CORRECT/WRONG sits still before the score starts counting
  scoreCount: 1800,   // score counting up/down on the result screen
  pulses: 5,          // number of size pulses while the score counts
  resultHold1: 2000,  // pause after the score finishes, before the leaderboard
  lbShow: 1500,       // leaderboard visible before the names start moving
  lbMove: 1000,       // names sliding to their new positions
  lbHold: 5000,       // leaderboard stays after moving, then fades out
  timeoutShow: 2000,  // how long the TIME OUT screen stays up (short: the buzzers are already open again)
  // a wrong answer while the clue is still being played: a short WRONG and straight back to the clue, no leaderboard
  wrongHold0: 500, wrongCount: 900, wrongHold1: 700,
};
// the animations in style.css read their durations from these CSS variables
export const applyTimeVars = () => { for (const [k, v] of Object.entries({ ov: TIME.overlay, pop: TIME.popIn, fade: TIME.fade, count: TIME.countStep, move: TIME.lbMove })) document.documentElement.style.setProperty("--t-" + k, v + "ms"); };

// a number that counts from `from` to `to` (optionally pulsing and ticking). Resolves when done.
export const countTo = (el, from, to, dur, { pulse = false, sfx = () => {} } = {}) => new Promise(res => {
  const t0 = performance.now(); let lt = 0;
  const tick = now => {
    const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    if (pulse && from !== to && p < 1 && now - lt > 75) { lt = now; sfx("tick", to >= from, p); }
    el.textContent = Math.round(from + (to - from) * e);
    if (pulse) el.style.transform = `scale(${1 + 0.22 * Math.abs(Math.sin(p * Math.PI * TIME.pulses))})`;
    if (p < 1) requestAnimationFrame(tick); else { el.style.transform = ""; res(); }
  };
  requestAnimationFrame(tick);
});

// the 3-2-1: shows 3, 2, 1 in `el`, then calls done(). Stops quietly as soon as alive() is false.
export function runCountdown(el, { sfx = () => {}, alive = () => true, done = () => {} } = {}) {
  let n = 3;
  const step = () => {
    if (!alive()) return;
    if (n === 0) return done();
    sfx("count"); el.textContent = n; el.className = "cd"; void el.offsetWidth; el.className = "cd go";
    n--; setTimeout(step, TIME.countStep);
  };
  step();
}

// els: { flash, lb, to, tn }  (the containers each page provides)
// state(): { players, teams, teamsOn, live }   (live: a clue is being played right now)   sfx(name, ...args): optional sounds
// onTimer(visible, timerData): the page shows/hides its own timer box   onResultDone(): after the leaderboard has faded
export function createScenes({ els, state, sfx = () => {}, onTimer = () => {}, onResultDone = () => {} }) {
  const { flash: f, lb, to: toEl, tn } = els;
  const tdot = p => { const s = state(); return s.teamsOn ? dot(s.teams, p) : ""; };
  let resTok = 0, busy = false, firstRes = true, lastRes = null, lateT = 0;
  let tmLive = 0, firstTimer = true, toT = 0;

  // ----- answer timer (started by the host after a buzz) -----
  const hideTimer = () => { tn.className = "tn"; onTimer(false); };
  function runTimer(secs, tok, v) {
    let n = secs; onTimer(true, v);
    const step = () => {
      if (tok !== tmLive || n === 0) return;
      sfx("timer", n); tn.textContent = n; tn.className = "tn"; void tn.offsetWidth; tn.className = "tn go" + (n <= 3 ? " low" : "");
      n--; setTimeout(step, 1000);
    };
    step();
  }
  function showTimeout() {
    hideTimer(); sfx("timeout"); clearTimeout(toT); toEl.className = "to show";
    toT = setTimeout(() => { toEl.className = "to out"; toT = setTimeout(() => { toEl.className = "to"; }, TIME.fade); }, TIME.timeoutShow);
  }
  // feed it every value of rooms/<room>/timer
  const timerUpdate = v => {
    const tok = ++tmLive, first = firstTimer; firstTimer = false;
    if (!v) return hideTimer();
    if (v.over) { if (!first) showTimeout(); return; }
    runTimer(v.secs, tok, v);
  };
  const hideTimeout = () => { clearTimeout(toT); toEl.className = "to"; };

  // ----- CORRECT / WRONG, then the leaderboard -----
  // feed it every value of rooms/<room>/result
  const onResult = r => {
    if (firstRes) { firstRes = false; lastRes = r?.t; return; }   // ignore whatever result was already there on page load
    if (!r || r.t === lastRes) return;
    lastRes = r.t;
    clearTimeout(lateT);
    lateT = setTimeout(() => runResult(r), r.late ? TIME.timeoutShow + TIME.fade : 0);   // a timeout result waits for the TIME OUT screen
  };
  const stopResult = () => { clearTimeout(lateT); resTok++; busy = false; f.className = "flash"; lb.className = "lb"; };   // cancel and hide
  // the game moved on (a new clue, or someone buzzed): take every scene off the clue at once
  const clear = () => { hideTimeout(); stopResult(); };
  async function runResult(r) {
    busy = true;
    const { players, teams, teamsOn, live: clueLive } = state(), brief = !r.ok && clueLive;
    const tok = ++resTok, live = () => tok === resTok, c = r.ok ? "ok" : "no";
    lb.className = "lb"; f.className = "flash"; void f.offsetWidth;
    f.innerHTML = `<b>${r.ok ? "CORRECT!" : "WRONG!"}</b><div class="who"><span class="nm">${tdot(players[r.id])}${esc(r.name)}</span><span class="sc ${c}">${r.from}</span></div>`;
    f.className = "flash show " + c; sfx(r.ok ? "correct" : "wrong");
    await sleep(brief ? TIME.wrongHold0 : TIME.resultHold0); if (!live()) return;
    await countTo(f.querySelector(".sc"), r.from, r.to, brief ? TIME.wrongCount : TIME.scoreCount, { pulse: true, sfx }); if (!live()) return;
    await sleep(brief ? TIME.wrongHold1 : TIME.resultHold1); if (!live()) return;
    if (brief) { f.className = "flash out " + c; await sleep(TIME.fade); if (live()) stopResult(); return; }

    // leaderboard: teams on top (when enabled), then players. Each list is ranked by the old and by the new scores.
    const rows = arr(r.rows), sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
    const tm = teamsOn ? Object.entries(teams).map(([id, t], i) => { const m = rows.filter(x => players[x.id]?.team === id); return { id: "t" + id, num: i, name: t.name, from: sum(m, "from"), to: sum(m, "to"), dot: `<i class="dot" style="background:${esc(t.color)}"></i>`, team: id }; }) : [];
    const pl = rows.map(x => ({ ...x, dot: tdot(players[x.id]) }));
    const lists = tm.length ? [tm, pl] : [pl], total = lists.reduce((t, l) => t + l.length, 0);
    const ranks = lists.map(l => ["from", "to"].map(k => [...l].sort((a, b) => b[k] - a[k] || a.num - b.num).map(x => x.id)));
    lb.innerHTML = `<h2>Leaderboard</h2>` + lists.map((l, li) => (tm.length ? `<div class="lbh">${li ? "Players" : "Teams"}</div>` : "") + `<div class="lbl" style="--n:${total};--c:${l.length}">` + l.map(x =>
      `<div class="lbr" data-id="${x.id}" style="transform:translateY(calc(var(--rh) * ${ranks[li][0].indexOf(x.id)}))"><span class="rk">${ranks[li][0].indexOf(x.id) + 1}</span><span class="nm">${x.dot}${esc(x.name)}</span><span class="sc">${x.to}</span><span class="ar"></span></div>`).join("") + `</div>`).join("");
    lb.className = "lb show"; f.className = "flash out " + c; sfx("swoosh");   // crossfade: leaderboard in while the result fades out
    await sleep(TIME.fade); if (!live()) return;
    f.className = "flash";
    await sleep(Math.max(0, TIME.lbShow - TIME.fade)); if (!live()) return;
    sfx("whoosh");
    const mine = players[r.id]?.team;
    lists.forEach((l, li) => l.forEach(x => {
      const el = lb.querySelector(`[data-id="${x.id}"]`), a = ranks[li][0].indexOf(x.id), b = ranks[li][1].indexOf(x.id);
      el.style.transform = `translateY(calc(var(--rh) * ${b}))`;
      el.querySelector(".rk").textContent = b + 1;
      if (x.id === r.id || (x.team && x.team === mine)) el.classList.add(c);
      if (a !== b) el.querySelector(".ar").innerHTML = `<span class="${b < a ? "up" : "dn"}">${b < a ? "▲" : "▼"} ${Math.abs(a - b)}</span>`;
    }));
    await sleep(TIME.lbHold); if (!live()) return;
    lb.className = "lb out"; await sleep(TIME.fade); if (!live()) return;
    lb.className = "lb";
    busy = false; onResultDone();
  }
  return { timerUpdate, hideTimeout, onResult, stopResult, clear, get busy() { return busy; } };
}
