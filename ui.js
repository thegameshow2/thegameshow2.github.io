// Pure helpers shared by every page: no Firebase, no page state. Safe to import anywhere.

// ----- timing shared by the big screen and the host -----
// The big screen counts 3-2-1 with COUNT_STEP between numbers; the host opens the buzzers when it ends.
export const COUNT_STEP = 1000;
export const BUZZ_DELAY = 3 * COUNT_STEP + 300;

export const TEAM_COLORS = ["#22d3ee", "#f472b6", "#fbbf24", "#4ade80", "#a78bfa", "#fb923c", "#f87171", "#60a5fa"];

// ----- data helpers -----
export const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const arr = x => Object.values(x || {});                       // Firebase turns arrays into objects; this undoes it
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const parseKey = k => String(k).split("-").map(Number);        // "2-3" -> [2, 3]  (category/tier index, clue/level index)
export const byNum = (a, b) => a[1].num - b[1].num;                   // sort helper for Object.entries(players)
export const byScore = (a, b) => b[1].score - a[1].score || a[1].num - b[1].num;
// team scores, best first: a team's score is the sum of its players' scores (used by the big screen and the phones)
export const teamTotals = (players, teams) => Object.entries(teams || {})
  .map(([id, t]) => ({ id, t, score: Object.values(players || {}).filter(p => p.team === id).reduce((a, p) => a + p.score, 0) }))
  .sort((a, b) => b.score - a.score);
// who picks the next tile: the last player who answered correctly (or was chosen by the host), else the first player who joined
export const pickerOf = (players, id) => players?.[id] ? id : Object.entries(players || {}).sort(byNum)[0]?.[0] ?? null;
export const nextNum = players => Math.max(0, ...Object.values(players).map(p => p.num)) + 1;

// all tile keys of a board made of categories x clues, e.g. ["0-0","0-1","1-0"]
export const gridKeys = b => b.categories.flatMap((c, i) => arr(c.clues).map((_, r) => i + "-" + r));

// ----- DOM helpers -----
// innerHTML only when the markup actually changed: no flicker, no lost audio/scroll state, cheap re-renders.
// Returns true when it changed.
export function setHtml(el, html) {
  if (el._html === html) return false;
  el._html = html; el.innerHTML = html; return true;
}
export const dot = (teams, p) => { const t = teams?.[p?.team]; return t ? `<i class="dot" style="background:${esc(t.color)}"></i>` : ""; };

// ----- audio player (custom round play button) -----
export const audioHtml = (src, sm) => `<div class="aud${sm ? " sm" : ""}"><button class="pl" aria-label="Play"><svg viewBox="0 0 24 24"><path class="ip" d="M8 5v14l11-7z"/><path class="ia" d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg></button><audio src="${esc(src)}" preload="auto"></audio></div>`;
export function bindAudio(root) {
  root.addEventListener("click", e => {
    const b = e.target.closest(".pl"); if (!b) return;
    const a = b.parentElement.querySelector("audio");
    if (a.paused) { root.querySelectorAll("audio").forEach(x => x !== a && x.pause()); a.play().catch(() => {}); } else a.pause();
  });
  const mark = (e, on) => e.target.closest?.(".aud")?.classList.toggle("playing", on);
  for (const ev of ["play", "pause", "ended"]) root.addEventListener(ev, e => mark(e, ev === "play"), true);
}
