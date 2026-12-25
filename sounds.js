// Uploaded reaction sounds, shared by every room.
// They live in ONE room, so only the host of that room (its password) can change them, and every other room just plays them:
//   games/<SOUND_ROOM>/sounds/<reaction>    the sound itself (a small WAV as a data URL)
//   games/<SOUND_ROOM>/soundsAt/<reaction>  { t, name, secs }: what is uploaded and when. Pages watch only this small list.
// A reaction with no upload plays its built-in sound from sound.js.
import { db, ref, get, set, onValue, room, esc, setHtml } from "./common.js";
import { SFX, ctx, sfx } from "./sound.js";
import { REACTIONS, reactionSvg } from "./reactions.js";

export const SOUND_ROOM = "alnabolsi";
const MAX_SECS = 5, RATE = 24000;          // longer files are cut; every sound is stored mono at this quality (about 0.3 MB at most)
const at = path => ref(db, `games/${SOUND_ROOM}/${path}`);
const decode = buf => new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, RATE).decodeAudioData(buf);

// ----- playing -----
const clips = {}, have = {};               // reaction -> decoded sound / the version this page has
export function playReaction(k, always = false) {   // always: also when this device is muted (the host's Play button)
  if (!clips[k]) { const was = SFX.on; if (always) SFX.on = true; sfx(k); SFX.on = was; return; }
  if (!SFX.on && !always) return;
  try {
    const c = ctx(), s = c.createBufferSource(), g = c.createGain(); c.resume();
    s.buffer = clips[k]; g.gain.value = SFX.vol; s.connect(g).connect(c.destination); s.start();
  } catch (e) { console.warn(e); }
}

// ----- loading: each version is downloaded once per device, then kept in the browser's cache -----
async function fetchSound(k, t) {
  const store = await window.caches?.open("reaction-sounds").catch(() => null), key = `/reaction-sound/${k}/${t}`;
  const hit = await store?.match(key); if (hit) return hit.arrayBuffer();
  const data = (await get(at("sounds/" + k))).val(); if (!data) return null;
  const buf = await (await fetch(data)).arrayBuffer();
  if (store) {
    for (const old of await store.keys()) if (new URL(old.url).pathname.startsWith(`/reaction-sound/${k}/`)) await store.delete(old);
    await store.put(key, new Response(buf.slice(0))).catch(() => {});
  }
  return buf;
}
export function watchSounds(onList = () => {}) {
  return onValue(at("soundsAt"), s => {
    const list = s.val() || {}; onList(list);
    for (const { k } of REACTIONS) {
      const t = list[k]?.t ?? null; if ((have[k] ?? null) === t) continue;
      have[k] = t;
      if (!t) { delete clips[k]; continue; }
      fetchSound(k, t).then(b => b && decode(b)).then(c => { if (c && have[k] === t) clips[k] = c; })
        .catch(e => { console.warn(`Reaction sound "${k}" could not load:`, e); if (have[k] === t) delete clips[k]; });
    }
  });
}

// ----- uploading -----
function wav(samples) {
  const v = new DataView(new ArrayBuffer(44 + samples.length * 2)), txt = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); txt(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); txt(36, "data"); v.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) => v.setInt16(44 + i * 2, x * 32767, true));
  return new Blob([v.buffer], { type: "audio/wav" });
}
// any audio file -> mono, at most MAX_SECS long (faded out when cut), all brought to the same loudness
async function prepare(file) {
  if (file.size > 30e6) throw new Error("That file is over 30 MB. Use a shorter clip.");
  let b; try { b = await decode(await file.arrayBuffer()); } catch { throw new Error("This browser can't read that file. Try an MP3 or WAV."); }
  const cut = b.duration > MAX_SECS, n = Math.min(b.length, MAX_SECS * RATE), out = new Float32Array(n);
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / b.numberOfChannels; }
  let peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x));
  if (peak < 0.001) throw new Error("That file is silent" + (cut ? ` in its first ${MAX_SECS} seconds.` : "."));
  const fade = cut ? RATE * 0.3 : RATE * 0.01;
  for (let i = 0; i < n; i++) out[i] *= 0.9 / peak * Math.min(1, (n - i) / fade);
  const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(wav(out)); });
  return { data, cut, secs: Math.round(n / RATE * 10) / 10 };
}

// ----- the "Reaction sounds" box on the host panel (only in SOUND_ROOM) -----
export function mountSoundPanel(el) {
  if (room !== SOUND_ROOM) return;
  let list = {}, busy = null, note = {}, target = null;
  el.innerHTML = `<h2>Reaction sounds</h2><p class="hint">These play in every room. MP3, WAV or M4A, up to ${MAX_SECS} seconds (longer files are cut).</p><div class="rs-list"></div><input type="file" accept="audio/*" hidden>`;
  const box = el.querySelector(".rs-list"), input = el.querySelector("input");
  const draw = () => setHtml(box, REACTIONS.map(({ k, label }) => {
    const up = list[k], b = busy ? " disabled" : "";
    return `<div class="p">${reactionSvg(k)}<span class="n">${label}<span class="small">${busy === k ? "Working…" : note[k] ? esc(note[k]) : up ? `${esc(up.name)} · ${up.secs} s` : "Built-in sound"}</span></span>`
      + `<button class="bad" data-r="play" data-k="${k}">Play</button><button data-r="up" data-k="${k}"${b}>${up ? "Replace" : "Upload"}</button>${up ? `<button class="bad" data-r="del" data-k="${k}"${b}>Remove</button>` : ""}</div>`;
  }).join(""));
  const run = async (k, job) => {
    busy = k; delete note[k]; draw();
    try { const msg = await job(); if (msg) note[k] = msg; }
    catch (e) { console.error(e); note[k] = /permission.denied/i.test(e.code + " " + e.message) ? "Not saved: open this room with its host password again." : "Not saved. " + e.message; }
    busy = null; draw();
  };
  box.onclick = e => {
    const { r, k } = e.target.dataset;
    if (r === "play") playReaction(k, true);
    if (r === "up") { target = k; input.click(); }
    if (r === "del" && confirm("Remove this sound from every room? The built-in sound comes back.")) run(k, async () => { await set(at("soundsAt/" + k), null); await set(at("sounds/" + k), null); });
  };
  input.onchange = () => {
    const f = input.files[0], k = target; input.value = ""; if (!f || !k) return;
    run(k, async () => {
      const { data, cut, secs } = await prepare(f);
      await set(at("sounds/" + k), data);
      await set(at("soundsAt/" + k), { t: Date.now(), name: f.name.slice(0, 60), secs });
      return cut ? `Saved. Only the first ${MAX_SECS} seconds are used.` : "";
    });
  };
  el.hidden = false; draw();
  watchSounds(v => { list = v; draw(); });
}
