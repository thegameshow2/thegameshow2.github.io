// Guess Who: the rules, as plain functions (no Firebase, no DOM), so they can be tested on their own.
import { byScore, esc } from "../ui.js";

// 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 4 -> "4th", 11 -> "11th", 21 -> "21st" ...
export const ordinal = n => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

// a link a player may submit as their image
export const isUrl = s => /^https?:\/\/\S{4,1900}$/i.test(String(s || "").trim());

// ----- what a player submits: rooms/<room>/guess/images/<playerId> holds ONE string -----
//   "https://..."            an image link
//   "data:image/jpeg;..."    a photo uploaded from the phone (shrunk first; deleted automatically, see guess-host.js)
//   "text:Tom Cruise"        a text pick (a name, a word, a phrase)
export const TEXT_MAX = 60;
export const isText = v => String(v || "").startsWith("text:");
export const isUpload = v => String(v || "").startsWith("data:image/");
export const textOf = v => String(v || "").slice(5);
// the picture (or the text card) for a submission, to put inside a .gframe
export const face = v => !v ? "" : isText(v)
  ? `<span class="gtext" style="--len:${Math.max(4, textOf(v).length)}">${esc(textOf(v))}</span>`
  : `<img src="${esc(v)}" referrerpolicy="no-referrer" alt="" onerror="this.classList.add('broken')">`;

// People often copy the link of a search results page instead of the image itself. Where the real image link is
// inside that link (Google Images, Bing, Yandex, Google redirects) it is pulled out; otherwise the link is returned as it is.
export function cleanLink(raw) {
  const s = String(raw || "").trim();
  let u; try { u = new URL(s); } catch { return s; }
  const q = k => u.searchParams.get(k), h = u.hostname;
  const inner = (/google\./.test(h) && (q("imgurl") || (u.pathname === "/url" && (q("url") || q("q")))))
    || (/bing\.com$/.test(h) && q("mediaurl")) || (/yandex\./.test(h) && q("img_url"));
  return inner && isUrl(inner) ? inner.trim() : s;
}
// a link that is certainly a web page rather than an image: say so before even trying to load it
export function pageLinkHint(url) {
  let u; try { u = new URL(url); } catch { return ""; }
  if (/(^|\.)google\.|bing\.com$|duckduckgo\.com$|yandex\./.test(u.hostname) && /search|images|imgres|^\/$/.test(u.pathname + "/" + u.search)) return "That is a link to a search page, not to the image.";
  if (/pinterest\./.test(u.hostname) && u.pathname.startsWith("/pin/")) return "That is a link to a Pinterest page, not to the image.";
  return "";
}

const shuffle = (a, rand) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

// Gives every id ANOTHER id, each id used exactly once: { playerId: ownerOfTheImageTheyMustGuess }.
// Nobody gets their own image. Needs at least 2 ids.
export function derange(ids, rand = Math.random) {
  const n = ids.length; if (n < 2) return null;
  for (let t = 0; t < 200; t++) {
    const p = shuffle(ids, rand);
    if (p.every((x, i) => x !== ids[i])) return Object.fromEntries(ids.map((id, i) => [id, p[i]]));
  }
  return Object.fromEntries(ids.map((id, i) => [id, ids[(i + 1) % n]]));   // always valid: everyone gets their neighbour's
}

// players who have submitted an image, in join order
export const readyIds = (players, images) => Object.entries(players).filter(([id]) => images?.[id]).sort((a, b) => a[1].num - b[1].num).map(([id]) => id);

// the game's starting state, or null when fewer than 2 players are ready
export function startGame(players, images, rand = Math.random) {
  const order = readyIds(players, images), assign = derange(order, rand);
  return assign ? { order, assign, n: order.length } : null;
}

// Points for a correct guess in `round`: the number of players, minus one for every EARLIER round in which somebody guessed (never
// below 1). Everyone who guesses in the same round gets the same points and the same place. revealed = { playerId: { round, pts, rank } }
export function standing(n, revealed, round) {
  const before = new Set(Object.values(revealed || {}).map(r => r.round ?? "r" + r.rank).filter(r => r !== round)).size;
  return { rank: before + 1, pts: Math.max(1, n - before) };
}

export const rankPlayers = players => Object.entries(players).sort(byScore);
