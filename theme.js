// Room themes. The host picks one on the host panel; it is saved in games/<room>/theme and every screen in the room
// (big screen, phones, host, editor) follows it, so the whole game looks the same everywhere.
// Each theme is a block of CSS variables plus a few signature details in style.css (search for data-theme="...").
// Every page's <head> also applies the last theme this device saw, so there is no flash of the wrong theme on load.
export const THEMES = [
  ["studio", "Prime Time"],          // TV studio: bulb-framed board, gold numerals, contestant lecterns
  ["print", "Paper Print"],          // two-ink print on a paper sheet, lying on rich blue: overprinted numbers, stamped ticks
  ["majlis", "Majlis Nights"],       // indigo night, arched windows, eight-point star lattice
  ["tabletop", "Board Game Night"],  // cards on a table, a colour per category, pawns on a score track
  ["departures", "Departures"],      // airport hall: split flaps (flaps.js), yellow signs, the phone is a boarding pass
  ["album", "Sticker Album"],        // glossy stickers, a colour per row, shiny foils for the top value, a portrait per player
  ["pool", "Pool Party"],            // a pool from above: ceramic tiles that sink, players in swimming lanes, a swim-ring buzzer
];
export const DEFAULT_THEME = "studio";
export const themeOk = t => THEMES.some(([k]) => k === t) ? t : DEFAULT_THEME;
export function applyTheme(t) {
  t = themeOk(t);
  document.documentElement.dataset.theme = t;
  localStorage.setItem("theme", t);
  dispatchEvent(new CustomEvent("themechange", { detail: t }));
  return t;
}
