// Mode: Guess Who. A "session" mode: no board, no clues, no buzzer. Every screen gets its own UI from this mode:
//   phone   -> modes/guess-phone.js    (the player's screen; also "My play area" on the host page)
//   host    -> modes/guess-host.js     (approvals, rounds)
//   display -> modes/guess-display.js  (scoreboard, reveal wall)
// It is built in (no editor): the host picks "Guess Who" in the board list and presses Load board.
import phone from "./guess-phone.js";
import host from "./guess-host.js";
import display from "./guess-display.js";

export default {
  id: "guess", label: "Guess Who", tag: " (built-in)", kind: "session", builtin: true,
  phone, host, display,
  blank: () => ({ type: "guess", name: "Guess Who", categories: [] }),
  normalize: b => ({ ...b, categories: [] }),
  publicBoard: () => ({ categories: [] }),
  tileKeys: () => [],
  renderBoard: () => ({ html: "" }),
};
