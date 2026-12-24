// Firebase, the room code, rooms and their host password, and the few constants every page shares.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, get, ref, set, update, push, remove, onValue, runTransaction, serverTimestamp, query, orderByValue, endAt, limitToFirst } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "./config.js";

import { applyTheme } from "./theme.js";
export { THEMES, applyTheme } from "./theme.js";
export * from "./ui.js";
export * from "./modes/index.js";
export { get, ref, set, push, remove, onValue, runTransaction, serverTimestamp };

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);

export const $ = id => document.getElementById(id);

// ----- room: the code in the link, else the last one used, else "main" -----
export const cleanRoom = x => String(x || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20);
export const room = cleanRoom(new URLSearchParams(location.search).get("room") || localStorage.getItem("room")) || "main";
localStorage.setItem("room", room);
export const R = path => ref(db, `games/${room}/${path}`);          // R("buzz") -> games/<room>/buzz (what every screen may see)
export const LIB = path => ref(db, `vault/${room}/${path}`);        // LIB("boards") -> vault/<room>/boards (boards with answers, uploads: this room's host only)
// every page follows the room's theme (the host picks it)
onValue(R("theme"), s => applyTheme(s.val()));

// ----- rooms and the host password -----
// Nobody signs in. A host's device gets an anonymous Firebase id by itself; hosting a room = that id is listed at hosts/<room>/<id>
// with the hash of the room's password, which the database rules compare with keys/<room>/hash (nobody can read either of them).
// All of it is enforced by the database rules (database.rules.json), not by these pages.
export const PASS_MIN = 6;
const DAY = 864e5;
export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), n => "abcdefghjkmnpqrstuvwxyz23456789"[n % 31]).join("");   // no look-alikes (i l o 0 1)
export const roomExists = async code => (await get(ref(db, `games/${code}/created`))).exists();
export const myRooms = () => { try { return JSON.parse(localStorage.getItem("myrooms")) || []; } catch { return []; } };   // rooms this device has hosted
const remember = (code, keep = true) => localStorage.setItem("myrooms", JSON.stringify([...(keep ? [code] : []), ...myRooms().filter(r => r !== code)].slice(0, 12)));
const denied = e => /permission.denied/i.test(e?.code + " " + e?.message);

// slow on purpose (PBKDF2), so passwords can't be tried quickly; the room code is the salt
async function passHash(code, pass) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode("gameshow:" + code), iterations: 310000 }, k, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, "0")).join("");
}
async function deviceId() {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser.uid;
  try { return (await signInAnonymously(auth)).user.uid; }
  catch (e) { console.error(e); throw new Error(e.code === "auth/network-request-failed" ? "No connection. Check the internet and try again." : "Could not start a host session (" + e.code + "). Try again in a moment."); }
}
export async function createRoom(code, pass) {
  const taken = () => new Error(`"${code}" is already taken. Pick another code.`);
  if (await roomExists(code)) throw taken();
  const [uid, hash] = await Promise.all([deviceId(), passHash(code, pass)]);
  try { await update(ref(db), { [`keys/${code}/hash`]: hash, [`hosts/${code}/${uid}`]: hash, [`seen/${code}`]: serverTimestamp(), [`games/${code}/created`]: Date.now() }); }
  catch (e) { throw denied(e) ? taken() : e; }
  remember(code);
}
const isHost = () => get(LIB("ok")).then(() => true, e => { if (denied(e)) return false; throw e; });
export async function stopHosting() { await remove(ref(db, `hosts/${room}/${await deviceId()}`)); remember(room, false); location.href = "home.html"; }

// host.html and editor.html: asks for the room's password unless this device already hosts it, then shows #app and calls onHost() once
export async function hostLogin(onHost) {
  const box = $("login"), code = new URLSearchParams(location.search).get("room");
  if (!code) return location.replace("home.html");
  const start = () => { box.hidden = true; $("app").hidden = false; remember(room); set(ref(db, "seen/" + room), serverTimestamp()).catch(console.warn); tidy(); onHost(); };
  try {
    const uid = await deviceId();
    if (await isHost()) return start();
    if (!await roomExists(room)) { remember(room, false); box.innerHTML = `<h2>No room called "${room}"</h2><p>It may have been deleted, or the code has a typo.</p><p><a href="home.html">Create or open a room</a></p>`; box.hidden = false; return; }
    box.innerHTML = `<h2>Host room "${room}"</h2><form><input type="text" name="username" value="${room}" autocomplete="username" hidden><div class="row"><input id="pw" class="grow" type="password" autocomplete="current-password" placeholder="Host password"><button>Open</button></div></form><p id="lerr" class="homeerr" role="alert"></p><p class="small"><a href="play.html?room=${room}">I'm a player</a> · <a href="home.html">Another room</a></p>`;
    box.hidden = false; $("pw").focus();
    box.querySelector("form").onsubmit = async e => {
      e.preventDefault(); const b = box.querySelector("button"); if (b.disabled) return;
      b.disabled = true; $("lerr").textContent = "";
      try { await set(ref(db, `hosts/${room}/${uid}`), await passHash(room, $("pw").value)); return start(); }
      catch (x) { $("lerr").textContent = denied(x) ? "Wrong password." : x.message; }
      b.disabled = false; $("pw").select();
    };
  } catch (e) { box.innerHTML = `<h2>Can't open the room</h2><p id="lerr" class="homeerr"></p>`; $("lerr").textContent = e.message; box.hidden = false; }
}

// There is no server, so every host page that opens clears a few forgotten things of any room (the rules only allow it when they are old):
// photos uploaded in Guess Who more than 3 hours ago, and rooms nobody has hosted for 14 days.
async function tidy() {
  // the rules only allow this one cut-off, rounded to the day (or hour): they can compare a query's limit with == but not with <
  const old = async (path, age, step) => Object.keys((await get(query(ref(db, path), orderByValue(), endAt(Date.now() - Date.now() % step - age), limitToFirst(20)))).val() || {});
  try {
    for (const r of await old("uploads", DAY / 8, DAY / 24)) if (r !== room) await update(ref(db), { [`games/${r}/guess/images`]: null, [`uploads/${r}`]: null });
    for (const r of await old("seen", 14 * DAY, DAY)) await update(ref(db), Object.fromEntries(["games", "vault", "hosts", "keys", "seen"].map(p => [`${p}/${r}`, null]))).catch(() => {});   // refused for rooms marked in keep/
  } catch (e) { console.warn("Clean-up skipped:", e.message); }
}
