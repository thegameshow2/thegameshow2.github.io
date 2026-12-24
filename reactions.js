// Reactions: players throw a small speech bubble (with a sound) at the big screen and at the other players' phones.
// Stored at rooms/<room>/react/<playerId> = { k, t }: one record per player, overwritten by the next one, so nothing piles up.
// To add a reaction: add a line to REACTIONS (drawing inside the bubble, about x 20-100 and y 16-82) and a sound in sound.js.
import { esc } from "./ui.js";

export const COOLDOWN = 2500;   // ms a player waits between two reactions
const SHOW = 2600, MAX = 4;     // how long a bubble stays, and how many can be on screen at once

const ink = `fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
const dashes = `<path d="M-13 34L1 38M-15 52L-1 52M-13 70L1 65" fill="none" stroke="#000" stroke-width="9" stroke-linecap="round"/><path d="M-13 34L1 38M-15 52L-1 52M-13 70L1 65" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`;

export const REACTIONS = [
  { k: "laugh", label: "Laugh", art: dashes
    + `<path d="M30 24l15 7-15 7M91 24l-15 7 15 7" ${ink}/><path d="M26 47Q60 41 95 47Q94 83 60 83Q28 83 26 47Z"/>`
    + `<path d="M33 48l10-1 0 9-8 0zM46 47l12-1 0 10-12 0zM61 46l12 1 0 9-12 0zM76 47l11 1-2 8-9 0z" fill="#fff"/><path d="M39 74Q49 61 60 68Q72 61 82 73Q73 80 60 80Q47 80 39 74Z" fill="#d3100f"/><path d="M50 69l5 0" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` },
  { k: "tongue", label: "Tongue out", art:
      `<circle cx="38" cy="32" r="12" fill="#fff" stroke="#000" stroke-width="5"/><circle cx="42" cy="34" r="4.5"/><path d="M72 34q11-13 22 0M74 22l18-5" ${ink}/>`
    + `<path d="M28 53Q60 63 94 50Q88 68 62 68Q38 68 28 53Z"/><path d="M36 56l11 2-1 6-7-3zM80 56l8-3-5 8-5 1z" fill="#fff"/><path d="M48 62Q62 57 76 62L77 84Q75 98 62 98Q49 98 47 84Z" fill="#d3100f" stroke="#000" stroke-width="5" stroke-linejoin="round"/><path d="M62 68L62 85" stroke="#7d0606" stroke-width="3.5" stroke-linecap="round"/><path d="M54 70l0 9" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` },
  { k: "oof", label: "Oof", art:
      `<path d="M27 25l16 15M43 25l-16 15M77 25l16 15M93 25l-16 15" ${ink}/><ellipse cx="60" cy="64" rx="15" ry="18"/><path d="M49 73Q60 62 71 73Q67 80 60 80Q53 80 49 73Z" fill="#d3100f"/><path d="M52 51q8-4 16 0l-1 6-14 0z" fill="#fff"/>`
    + `<path d="M28 56l-7 5 8 4-6 6M92 56l8 5-8 4 6 6" fill="none" stroke="#000" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>` },
  { k: "airhorn", label: "Airhorn", art: dashes
    + `<path d="M62 32L30 20Q22 40 30 60L62 47Z" fill="#e9e9e9" stroke="#000" stroke-width="5" stroke-linejoin="round"/><ellipse cx="29" cy="40" rx="6" ry="20" stroke="#000" stroke-width="4"/><path d="M62 30l14 0 0 20-14 0z" stroke="#000" stroke-width="4" stroke-linejoin="round"/>`
    + `<path d="M58 53Q70 46 84 53L84 81Q71 86 58 81Z" fill="#d3100f" stroke="#000" stroke-width="5" stroke-linejoin="round"/><path d="M64 59l0 16" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M76 24l14-4" ${ink}/>` },
  { k: "cry", label: "Cry", art:
      `<path d="M26 34q10 9 20 0M74 34q10 9 20 0M27 22l14-5M93 22l-14-5" ${ink}/><path d="M29 43Q27 62 24 74Q31 82 40 77Q41 58 42 43ZM78 43Q79 58 81 77Q90 81 97 73Q93 60 91 43Z" fill="#3aa8f5" stroke="#000" stroke-width="4" stroke-linejoin="round"/>`
    + `<path d="M44 80Q46 52 60 52Q75 52 77 80Q60 71 44 80Z"/><path d="M52 74Q60 62 69 74Q60 70 52 74Z" fill="#d3100f"/><path d="M52 57q8-3 16 0l-1 4-14 0z" fill="#fff"/>` },
  { k: "snore", label: "Boring", art:
      `<path d="M24 42q9 8 18 0M58 42q9 8 18 0" ${ink}/><ellipse cx="51" cy="66" rx="12" ry="11"/><path d="M42 70Q51 62 60 70Q56 76 51 76Q46 76 42 70Z" fill="#d3100f"/><path d="M67 62q-3 11 5 11 8-1 4-11-4-7-9 0z" fill="#9fd8ff" stroke="#000" stroke-width="3.5"/>`
    + `<path d="M80 17l16 0-15 17 17 0M58 15l10 0-9 11 10 0" ${ink}/>` },
];

const BUBBLE = `<path d="M17 13C34 3 86 2 102 12C117 22 118 66 106 80C101 86 96 88 91 89L101 110L68 91C48 95 25 92 15 80C2 65 4 23 17 13Z" fill="#fff" stroke="#000" stroke-width="7" stroke-linejoin="round"/><path d="M106 24C112 42 111 66 102 77C96 83 90 84 85 85L92 97L69 86C52 89 36 88 26 83C48 86 72 84 86 78C101 70 107 50 106 24Z" fill="#c9c9cf"/>`;
export const reactionSvg = k => { const r = REACTIONS.find(x => x.k === k); return r ? `<svg class="rx-svg" viewBox="-20 -2 142 118" aria-hidden="true">${BUBBLE}${r.art}</svg>` : ""; };

// Listens for reactions. onReact(kind, playerId) runs for each new one; reactions thrown before the page opened are skipped.
export function watchReactions({ R, onValue }, onReact) {
  let seen = null;
  return onValue(R("react"), s => {
    const v = s.val() || {}, first = seen === null; seen ||= {};
    for (const [id, x] of Object.entries(v)) { if (!first && seen[id] !== x.t && REACTIONS.some(r => r.k === x.k)) onReact(x.k, id); seen[id] = x.t; }
  });
}

// The bubbles. anchor(playerId) may return the element with that player's name: the bubble then pops up from it (big screen).
// Without one, the bubble slides in from the right edge with the name under it (phones, or when a clue covers the scores).
export function createBubbles() {
  const side = document.createElement("div"); side.className = "rx-side"; document.body.append(side);
  const live = [];
  const drop = b => { const i = live.indexOf(b); if (i < 0) return; live.splice(i, 1); b.classList.add("out"); setTimeout(() => b.remove(), 300); };
  return (kind, name, el = null) => {
    while (live.length >= MAX) drop(live[0]);
    const b = document.createElement("div"), r = el?.getBoundingClientRect(), on = r && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight;
    b.innerHTML = reactionSvg(kind) + (on ? "" : `<span class="rx-name">${esc(name)}</span>`);
    if (on) {
      b.className = "rx-b rx-pop"; document.body.append(b);
      // the tail's tip touches the name; mirrored when there is no room on its left
      const w = b.offsetWidth, h = b.offsetHeight, x = r.left + Math.min(r.width / 2, 50);
      let flip = x - w * .85 < 8;
      let left = Math.max(8, Math.min(innerWidth - w - 8, x - w * .85)), top = r.top - h, moved = false;
      if (top < 8 || flip) {   // no room above or to the left of the name: beside it, on the side that has room
        top = Math.max(8, r.top + r.height / 2 - h); flip = r.left - w - 6 < 8; left = flip ? r.right + 6 : r.left - w - 6;
      }
      b.classList.toggle("flip", flip);
      // the spot is taken by a neighbour's bubble: step aside until it is free, and then say whose bubble this is
      const hit = () => live.some(o => o._at && Math.abs(o._at[0] - left) < w * .8 && Math.abs(o._at[1] - top) < h * .8);
      while (hit() && left > 8 - w && left < innerWidth) { left += (flip ? 1 : -1) * w * .9; moved = true; }
      if (moved && left >= 0 && left <= innerWidth - w) b.insertAdjacentHTML("beforeend", `<span class="rx-name">${esc(name)}</span>`);
      else if (moved) left = Math.max(8, Math.min(innerWidth - w - 8, left));
      b._at = [left, top]; b.style.left = left + "px"; b.style.top = top + "px";
    } else { b.className = "rx-b rx-slide"; side.append(b); }
    live.push(b); setTimeout(() => drop(b), SHOW);
  };
}

// The row of reaction buttons on the phone. send(kind) stores it; the row rests for COOLDOWN after each one.
export function reactionBar(el, send) {
  el.innerHTML = REACTIONS.map(r => `<button data-k="${r.k}" aria-label="${r.label}" title="${r.label}">${reactionSvg(r.k)}</button>`).join("");
  let rest = false;
  el.onclick = e => {
    const b = e.target.closest("[data-k]"); if (!b || rest) return;
    rest = true; el.classList.add("rest"); b.classList.add("sent"); send(b.dataset.k);
    setTimeout(() => { rest = false; el.classList.remove("rest"); b.classList.remove("sent"); }, COOLDOWN);
  };
}
