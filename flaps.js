// Departures theme: text on split flaps, one flap per character. In every other theme the text stays plain.
import { esc } from "./ui.js";

const on = () => document.documentElement.dataset.theme === "departures";

// Only plain Latin text and numbers are split: Arabic letters have to stay joined.
export const flaps = text => {
  const s = String(text ?? "");
  if (!on() || !/^[\x20-\x7e]+$/.test(s)) return esc(s);
  return s.split(" ").filter(Boolean).map(w => `<span class="fl">${[...w].map(c => `<i>${esc(c)}</i>`).join("")}</span>`).join(" ");
};

// the flaps inside `root` clatter through random characters and stop on the right one
const any = c => { const set = /\d/.test(c) ? "0123456789" : "ABCDEFGHIKLMNOPRSTUVWXYZ"; return set[Math.floor(Math.random() * set.length)]; };
export function clatter(root) {
  if (!root || !on() || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const els = [...root.querySelectorAll(".fl i")].filter(e => !e.closest(".used"));
  els.forEach(e => e._final ??= e.textContent);
  const stop = els.map((_, i) => 4 + Math.min(14, Math.floor(i / 5)) + i % 3);
  let t = 0;
  const id = setInterval(() => {
    t++;
    els.forEach((e, i) => { if (t <= stop[i]) e.textContent = t === stop[i] ? e._final : any(e._final); });
    if (t > 20) clearInterval(id);
  }, 60);
}
