// Know Me: the rules, as plain functions (no Firebase, no DOM), so they can be tested on their own.
//
// games/<room>/know (every screen reads it):
//   phase    absent = lobby, "ask" = a question is open, "reveal" = its result, "done" = game over
//   round, rid    the round number, and an id that is new for every question asked (answers to an older question are ignored)
//   turn     the player the question is about            turns/{pid}  how many turns each player has had
//   q        {k, t: text, o: the 4 suggested options, by?}      used/{k}  built-in questions already asked
//   opts     {r: rid, o: the 4 final options}: written once that player accepts or replaces the suggestions; then everybody answers
//   in/{pid} = rid: that player has answered (never WHAT they answered)
//   sug/{id} {t, o, by}: questions added by the players and the host in the lobby
//   reveal   {pts[4], picks{pid: option}, gains{pid: points}, best, base{pid: score before}}
// vault/<room>/know/{pid} (only the host page can read it): the answers, "<rid>|p2" (picked option 2) or "<rid>|s4,3,3,0" (points given)
// The 4 options are always one string, separated by line breaks.
import BANK from "./know-questions.js";

export const TOTAL = 10, N = 4, Q_MAX = 140, OPT_MAX = 40;
// the reveal on the big screen, in ms: who picked what, then the points option by option (lowest first), then the scores
export const REVEAL = { names: 700, first: 2200, step: 1100, scores: 2200 + N * 1100 };

export const clean = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
export const joinOpts = list => Array.from({ length: N }, (_, i) => clean(list[i], OPT_MAX)).join("\n");
export const splitOpts = o => { const a = String(o ?? "").split("\n"); return Array.from({ length: N }, (_, i) => a[i] || ""); };
export const optsReady = o => { const a = splitOpts(o).map(x => x.toLowerCase()); return a.every(Boolean) && new Set(a).size === N; };   // all filled in, all different
export const textFor = (q, name) => String(q?.t || "").replaceAll("{name}", name || "this player");

// ----- whose turn: the fewest turns first, then in the order they joined -----
// somebody who joins late counts as one turn behind the leaders, so they are not asked several times in a row to catch up
export function turnsOf(players, turns) {
  const max = Math.max(0, ...Object.keys(players).map(id => turns?.[id] || 0));
  return Object.fromEntries(Object.keys(players).map(id => [id, turns?.[id] ?? Math.max(0, max - 1)]));
}
export function nextTurn(players, turns) {
  const t = turnsOf(players, turns);
  return Object.keys(players).sort((a, b) => t[a] - t[b] || players[a].num - players[b].num)[0] ?? null;
}
// how many turns everybody has had when it is the same for all (a fair moment to stop), else 0
export function fairLap(players, turns) {
  const v = Object.values(turnsOf(players, turns));
  return v.length && v.every(x => x === v[0]) ? v[0] : 0;
}

// ----- the next question: the players' own questions first (never about the one who wrote it), then the built-in ones -----
const any = (list, rand) => list[Math.floor(rand() * list.length)];
export function pickQuestion(S, id, rand = Math.random) {
  const mine = Object.entries(S.sug || {}).filter(([, s]) => s.by !== id);
  if (mine.length) {
    const [k, s] = any(mine, rand), sug = { ...S.sug }; delete sug[k];
    return { q: { k, t: s.t, o: s.o, by: s.by || null }, sug, used: S.used ?? null };
  }
  let used = { ...S.used }, left = BANK.map((_, i) => "b" + i).filter(k => !used[k]);
  if (!left.length) { used = {}; left = BANK.map((_, i) => "b" + i).filter(k => k !== S.q?.k); }   // all asked: start again
  const k = any(left, rand), [t, o] = BANK[+k.slice(1)];
  return { q: { k, t, o: joinOpts(o.split("|")), by: null }, sug: S.sug ?? null, used: { ...used, [k]: true } };
}
// opens a question. turn: a player chosen by the host (else the next in line). keep: same question, another player
export function openRound(S, players, { turn, keep } = {}, rand = Math.random) {
  const id = players[turn] ? turn : nextTurn(players, S.turns);
  const pick = keep && S.q && S.q.by !== id ? {} : pickQuestion(S, id, rand);
  return { ...S, ...pick, phase: "ask", turn: id, round: S.phase === "ask" ? S.round || 1 : (S.round || 0) + 1,
    rid: Date.now().toString(36) + Math.floor(rand() * 1e6).toString(36), opts: null, in: null, reveal: null };
}

// ----- answers -----
export const encPick = i => "p" + i;
export const encSplit = pts => "s" + pts.join(",");
export function decode(raw, rid) {
  const s = String(raw || ""); if (!rid || !s.startsWith(rid + "|")) return null;
  const v = s.slice(rid.length + 1);
  if (/^p[0-3]$/.test(v)) return { pick: +v[1] };
  if (/^s\d+(,\d+){3}$/.test(v)) { const pts = v.slice(1).split(",").map(Number); if (pts.reduce((a, b) => a + b, 0) === TOTAL) return { pts }; }
  return null;
}
// everybody gets the points of the option they picked; the player the question is about gets as much as the best guesser
export function score(turn, rid, players, answers) {
  const pts = decode(answers?.[turn], rid)?.pts; if (!pts) return null;
  const picks = {}, gains = {}, base = {};
  for (const [id, p] of Object.entries(players)) {
    base[id] = p.score || 0;
    const a = id === turn ? null : decode(answers?.[id], rid);
    if (a?.pick != null) { picks[id] = a.pick; gains[id] = pts[a.pick]; }
  }
  if (!Object.keys(picks).length) return null;
  const best = Math.max(...Object.values(gains)); gains[turn] = best;
  return { pts, picks, gains, best, base };
}
