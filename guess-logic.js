// Guess Who: the rules, as plain functions (no Firebase, no DOM), so they can be tested on their own.
import { byScore } from "../ui.js";

// 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 4 -> "4th", 11 -> "11th", 21 -> "21st" ...
export const ordinal = n => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

// a link a player may submit as their image
export const isUrl = s => /^https?:\/\/\S{4,1900}$/i.test(String(s || "").trim());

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

// points for the next correct guess: the number of players, minus one for every player who already guessed (never below 1)
export const pointsFor = (n, alreadyGuessed) => Math.max(1, n - alreadyGuessed);

export const rankPlayers = players => Object.entries(players).sort(byScore);
