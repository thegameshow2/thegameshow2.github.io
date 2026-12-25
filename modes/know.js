// Mode: Know Me. A "session" mode: no board, no clues, no buzzer. Each round is a question about one player, who shares 10 points
// between 4 options; everybody else picks one option and gets its points. Every screen gets its own UI from this mode:
//   phone   -> modes/know-phone.js    (the player's screen; also "My play area" on the host page)
//   host    -> modes/know-host.js     (start, swap the question, reveal, next round)
//   display -> modes/know-display.js  (the question, the reveal, the scores)
// The rules and the data it stores are in modes/know-logic.js, the built-in questions in modes/know-questions.js.
import phone from "./know-phone.js";
import host from "./know-host.js";
import display from "./know-display.js";

export default {
  id: "know", label: "Know Me", tag: " (built-in)", kind: "session", builtin: true,
  phone, host, display,
  blank: () => ({ type: "know", name: "Know Me", categories: [] }),
  normalize: b => ({ ...b, categories: [] }),
  publicBoard: () => ({ categories: [] }),
  tileKeys: () => [],
  renderBoard: () => ({ html: "" }),
};
