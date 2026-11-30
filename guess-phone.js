// Guess Who: the player screen (phones, and the "My play area" on the host page).
// mount(el, env) draws into `el`, listens to rooms/<room>/players and rooms/<room>/guess, and returns an unmount function.
// env: the page's common.js exports + { getPid(), sfx? }. Nothing here is specific to a page.
import { esc, arr, setHtml } from "../ui.js";
import { ordinal, isUrl, rankPlayers } from "./guess-logic.js";

const pic = src => `<img src="${esc(src)}" referrerpolicy="no-referrer" alt="" onerror="this.classList.add('broken')">`;
const grow = ta => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; };

export default {
  mount(el, env) {
    const { R, onValue, set } = env;
    let players = {}, S = {}, editing = false, submitKey = null, wasRevealed = null;
    el.innerHTML = `<div class="g">
      <div id="gHead" class="g-head"></div>
      <div id="gMsg" class="small"></div>
      <div id="gLobby" hidden><div id="gSubmit"></div><div id="gReady" class="g-ready"></div></div>
      <div id="gPlay" hidden>
        <div class="g-top"><div id="gMe"></div><div id="gQA" class="g-qa"></div></div>
        <div id="gCards" class="g-cards"></div>
      </div>
      <div id="gScores" class="g-scores"></div>
    </div>`;
    const q = s => el.querySelector(s), rows = {};   // rows: round -> its question/answer boxes

    // ----- the question / answer boxes: one pair per round, newest on top; a box shrinks to a compact reference when you leave it -----
    function qaRow(r) {
      const d = document.createElement("div"); d.className = "g-pair"; d.dataset.r = r;
      d.innerHTML = ["question", "answer"].map(k => `<label class="g-field"><span class="g-lab">My ${ordinal(r)} ${k}</span><textarea rows="1" data-r="${r}" data-k="${k[0]}" placeholder="${k === "question" ? "Ask something…" : "What was the answer?"}"></textarea></label>`).join("");
      d.querySelectorAll("textarea").forEach(ta => {
        const field = ta.closest(".g-field"), path = () => `guess/qa/${env.getPid()}/${r}/${ta.dataset.k}`;
        ta.addEventListener("input", () => grow(ta));
        ta.addEventListener("focus", () => field.classList.remove("done"));
        ta.addEventListener("blur", () => { set(R(path()), ta.value.trim() || null); field.classList.toggle("done", !!ta.value.trim()); grow(ta); });
        ta.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ta.blur(); } });
      });
      return d;
    }
    function renderQA(round) {
      const box = q("#gQA"), me = env.getPid();
      for (let r = 1; r <= round; r++) if (!rows[r]) { rows[r] = qaRow(r); box.insertBefore(rows[r], box.firstChild); }   // newest first
      for (const [r, d] of Object.entries(rows)) d.querySelectorAll("textarea").forEach(ta => {
        const v = S.qa?.[me]?.[r]?.[ta.dataset.k] ?? "";
        if (document.activeElement !== ta) { if (ta.value !== v) ta.value = v; ta.closest(".g-field").classList.toggle("done", !!v); }
        grow(ta);
      });
    }

    // ----- the lobby: submit an image link -----
    function drawSubmit(mine) {
      const box = q("#gSubmit");
      if (mine && !editing) {
        box.innerHTML = `<div class="g-done"><div class="gframe sm">${pic(mine)}</div><div><b>Your image is in ✓</b><p class="small">It will be given to another player.</p><button class="bad tiny" id="gEdit">Change</button></div></div>`;
        q("#gEdit").onclick = () => { editing = true; render(); };
        return;
      }
      box.innerHTML = `<span class="g-lab">Your image link</span><div class="row"><input id="gUrl" class="grow" type="url" placeholder="https://… (a link to an image)" value="${esc(mine)}"><button id="gSend">Submit</button></div><div id="gPrev" class="g-prev"></div><p id="gErr" class="small"></p>`;
      const url = q("#gUrl"), prev = () => { q("#gPrev").innerHTML = isUrl(url.value) ? `<div class="gframe sm">${pic(url.value.trim())}</div>` : ""; };
      url.addEventListener("input", prev); prev();
      const send = () => {
        if (!isUrl(url.value)) { q("#gErr").textContent = "Paste a full link that starts with http:// or https://"; return; }
        set(R(`guess/images/${env.getPid()}`), url.value.trim()); editing = false; render();
      };
      q("#gSend").onclick = send; url.onkeydown = e => { if (e.key === "Enter") send(); };
    }

    function render() {
      const me = env.getPid(), mine = players[me]; if (!mine) return;
      const phase = S.phase || "lobby", round = S.round || 1, images = S.images || {}, assign = S.assign || {}, rev = S.revealed || {};
      const order = arr(S.order).filter(id => players[id]), inGame = order.includes(me);
      setHtml(q("#gHead"), `<span class="who">${esc(mine.name)} · ${mine.score} pts</span><span class="g-pill">${phase === "lobby" ? "Lobby" : phase === "done" ? "Game over" : "Round " + round}</span>`);

      q("#gLobby").hidden = phase !== "lobby";
      q("#gPlay").hidden = !(phase !== "lobby" && inGame);
      q("#gMsg").textContent = phase !== "lobby" && !inGame ? "The game started without you. Watch the scoreboard below." : phase === "done" ? "Everybody guessed. Well played!" : "";

      if (phase === "lobby") {
        const key = (images[me] || "") + "|" + editing;
        if (key !== submitKey) { submitKey = key; drawSubmit(images[me] || ""); }
        const all = Object.entries(players).sort((a, b) => a[1].num - b[1].num), ready = all.filter(([id]) => images[id]).length;
        setHtml(q("#gReady"), `<div class="small">${ready} of ${all.length} players are ready. The host starts the game.</div>` + all.map(([id, p]) => `<span class="g-chip${images[id] ? " ok" : ""}">${images[id] ? "✓" : "…"} ${esc(p.name)}</span>`).join(""));
      } else submitKey = null;

      if (phase !== "lobby" && inGame) {
        const src = images[assign[me]], got = rev[me];
        setHtml(q("#gMe"), got
          ? `<div class="gcard me" style="--cw:112px"><div class="gframe ok">${pic(src)}<span class="g-badge">+${got.pts}</span></div><div class="gname">It was ${esc(players[assign[me]]?.name || "someone")}'s pick</div></div>`
          : `<div class="gcard q" style="--cw:112px"><div class="gframe">?</div><div class="gname">Who am I?</div></div>`);
        setHtml(q("#gCards"), order.filter(id => id !== me).map(id => `<div class="gcard${rev[id] ? " done" : ""}" style="--cw:84px"><div class="gframe">${pic(images[assign[id]])}${rev[id] ? `<span class="g-badge">✓ #${rev[id].rank}</span>` : ""}</div><div class="gname">${esc(players[id].name)}</div></div>`).join(""));
        renderQA(round);
        if (wasRevealed === false && got) env.sfx?.("correct");   // my card just got revealed
        wasRevealed = !!got;
      }

      setHtml(q("#gScores"), `<div class="sbh">Scoreboard</div><div class="ps">` + rankPlayers(players).map(([id, p], i) => `<div class="pr${id === me ? " me" : ""}"><b>${i + 1}</b><span>${esc(p.name)}${rev[id] ? ' <i class="g-tick">✓</i>' : ""}</span><em>${p.score}</em></div>`).join("") + `</div>`);
    }

    const offs = [onValue(R("players"), s => { players = s.val() || {}; render(); }), onValue(R("guess"), s => { S = s.val() || {}; render(); })];
    return () => offs.forEach(f => f());
  },
};
