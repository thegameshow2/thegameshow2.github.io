// The "Theme:" picker in the top-right corner: purple (default), white with purple accents, dark with purple accents.
// It only sets <html data-theme="...">; every colour in style.css comes from the variables each theme defines.
// The choice is remembered per device (localStorage). Each page also sets data-theme in its <head> so there is no flash.
const THEMES = [["purple", "Purple"], ["light", "White with purple accents"], ["dark", "Dark with purple accents"]];
const apply = t => { document.documentElement.dataset.theme = t; bar.querySelectorAll(".tdot").forEach(b => b.classList.toggle("on", b.dataset.t === t)); };
const bar = document.createElement("div");
bar.className = "themebar";
bar.innerHTML = "<span>Theme:</span>" + THEMES.map(([id, name]) => `<button class="tdot ${id}" data-t="${id}" title="${name}" aria-label="${name}"></button>`).join("");
bar.onclick = e => { const t = e.target.closest("[data-t]")?.dataset.t; if (t) { localStorage.setItem("theme", t); apply(t); } };
document.body.append(bar);
apply(localStorage.getItem("theme") || "purple");
