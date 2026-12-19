// Room themes. The host picks one on the host panel; it is saved in rooms/<room>/theme and every screen in the room
// (big screen, phones, host, editor) follows it, so the whole game looks the same everywhere.
// Each theme is a block of CSS variables plus a few signature details in style.css (search for data-theme="...").
// Every page's <head> also applies the last theme this device saw, so there is no flash of the wrong theme on load.
export const THEMES = [
  ["studio", "Prime Time"],          // TV studio: bulb-framed board, gold numerals, contestant lecterns
  ["print", "Pub Quiz Print"],       // two-ink risograph quiz sheet: overprinted numbers, stamped ticks
  ["majlis", "Majlis Nights"],       // indigo night, arched windows, eight-point star lattice
  ["tabletop", "Board Game Night"],  // cards on a table, a colour per category, pawns on a score track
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
