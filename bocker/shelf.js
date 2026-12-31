// Ritar bokhyllan på Mina böcker (/bocker/) och Vill läsa (/bocker/vill-lasa/).
// Böcker du vill läsa har fältet "want" med dagen de lades till. De saknar "read" och "year".
//
// Böckerna kommer från books.json (ändras via formuläret, se add.js).
// Vilket år som visas står efter # i adressen, t.ex. /bocker/#2025.
const nf = (n, d) => n.toLocaleString("sv-SE", { minimumFractionDigits: d, maximumFractionDigits: d });
const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Länk till boken på Goodreads. Böcker du lagt till själv har inget Goodreads-id, så de får en sökning.
const goodreadsUrl = (b) => /^\d+$/.test(b.id)
  ? `https://www.goodreads.com/book/show/${b.id}`
  : `https://www.goodreads.com/search?q=${encodeURIComponent(`${b.title} ${b.author}`)}`;

let books = [];

// Vald vy, "omslag" eller "ryggar". Webbläsaren minns valet till nästa besök.
let view = "omslag";
try { if (localStorage.getItem("bocker-vy") === "ryggar") view = "ryggar"; } catch {}

// Reservfärger för böcker utan omslag: [rygg, text, fält bakom författaren, text i fältet]
const COLORS = [
  ["#0c6836", "#ffffff", "#e6dcc3", "#1c1714"],
  ["#16385a", "#ffffff", "#afd5ea", "#111111"],
  ["#a3262a", "#ffffff", "#3b0f10", "#ffffff"],
  ["#f3ecd9", "#1c1714", "#b0703a", "#111111"],
  ["#e9b93a", "#1c1714", "#6b4a12", "#ffffff"],
  ["#2b2a2e", "#f3ecd9", "#c9553a", "#111111"],
  ["#8ab192", "#10231d", "#085749", "#ffffff"],
  ["#5b3a5e", "#ffffff", "#e3c4d6", "#1c1714"],
];
const NARROW = "'Avenir Next Condensed', 'Arial Narrow', sans-serif";
const FONTS = [
  "system-ui, sans-serif",
  "Georgia, serif",
  NARROW,
  "Futura, 'Trebuchet MS', sans-serif",
];
// Hur ljus en färg är (0–1) och hur stor kontrasten är mellan två färger (1–21)
const lightness = (color) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(color.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [dark, light] = [lightness(a), lightness(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};
const blackOrWhite = (bg) => (contrast(bg, "#ffffff") > contrast(bg, "#000000") ? "#ffffff" : "#000000");
// Omslagets två färger. Texten får den andra färgen om den går att läsa, annars svart eller vitt.
function coverPalette([bg, second]) {
  const fg = second && contrast(bg, second) >= 4.5 ? second : blackOrWhite(bg);
  return [bg, fg, second ?? bg, blackOrWhite(second ?? bg)];
}
// Efternamnet, även "le Carré" och liknande
const surname = (name) => name.match(/(?:\s(?:le|la|de|von|van|af))*\s+\S+$/i)?.[0].trim() ?? name;

// Ritar en bokrygg. Tjockleken följer antalet sidor och färgen omslaget. Höjd och typsnitt
// väljs av ett tal som räknas fram ur bokens id, så boken ser alltid likadan ut.
function spine(b) {
  let n = 0;
  for (const c of b.id + b.title) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const width = Math.round(17 + Math.min(b.pages || 300, 1500) * 0.036);
  const height = 212 + (n % 41);
  const [bg, fg, bandBg, bandFg] = b.colors ? coverPalette(b.colors) : COLORS[(n >>> 4) % COLORS.length];
  // Tunn ljus kant runt nästan svarta ryggar, så att de syns mot bakgrunden
  const edge = lightness(bg) < 0.02 ? "outline:1px solid rgba(255,255,255,0.16);outline-offset:-1px;" : "";
  const band = n % 5 < 3 ? `background:${bandBg};color:${bandFg}` : "";
  // Större text på tjocka böcker, mindre på långa titlar
  const size = Math.max(12, Math.min(22, Math.round(width * 0.45), Math.floor(260 / b.title.length)));
  const font = b.title.length > 20 ? NARROW : FONTS[(n >>> 8) % FONTS.length];
  const label = `${b.fullTitle} – ${b.author}${b.pages ? `, ${b.pages} sidor` : ""}`;
  return `
    <li class="slot">
      <a class="spine" href="${esc(goodreadsUrl(b))}" target="_blank" rel="noopener"
         title="${esc(label)}" aria-label="${esc(label)}"
         style="${edge}width:${width}px;height:${height}px;background:${bg};color:${fg};font-family:${font}">
        <span class="spine-title" style="font-size:${size}px"><span>${esc(b.title)}</span></span>
        <span class="spine-author" style="${band}">${esc(surname(b.author))}</span>
      </a>
    </li>`;
}

// Ritar en bok med omslag och text under
function cover(b) {
  return `
    <li class="book">
      <button class="edit" type="button" data-id="${esc(b.id)}" aria-label="Ändra ${esc(b.title)}" title="Ändra">✎</button>
      <a href="${esc(goodreadsUrl(b))}" target="_blank" rel="noopener" title="${esc(b.fullTitle)}">
        ${b.cover
          ? `<img class="cover" src="${esc(b.cover)}" alt="Omslag: ${esc(b.title)}" loading="lazy">`
          : `<div class="cover no-cover">${esc(b.title)}</div>`}
        <div class="info">
          <div class="title">${esc(b.title)}</div>
          ${b.series ? `<div class="series">${esc(b.series)}</div>` : ""}
          <div class="author">${esc(b.author)}</div>
          ${b.published ? `<div class="meta">Utgiven ${b.published}</div>` : ""}
          <div>
            ${b.rating ? `<span class="stars" aria-label="Mitt betyg ${b.rating} av 5">${stars(b.rating)}</span>` : ""}
            ${b.avg ? `<span class="avg" title="Snittbetyg på Goodreads">(${nf(b.avg, 2)})</span>` : ""}
          </div>
          ${b.genres?.length ? `<div class="meta">${b.genres.map(esc).join(" · ")}</div>` : ""}
        </div>
      </a>
        ${b.want ? `<button class="export done" type="button" data-id="${esc(b.id)}">Jag har läst den</button>` : ""}
    </li>`;
}

// Visar lästa böcker för ett år, med växlare och årslänkar
function showRead() {
  const read = books.filter((b) => !b.want);
  const years = [...new Set(read.map((b) => b.year))].sort((a, b) => b - a);
  const year = Number(location.hash.slice(1)) || years[0];
  const list = read.filter((b) => b.year === year);
  // Används av "Spara som bild" (export.js)
  window.shownYear = year;
  window.shownBooks = list;
  document.getElementById("export").hidden = list.length === 0;

  document.title = `Mina böcker ${year} – Duomilia`;
  document.getElementById("lead").innerHTML = `Lästa ${year}: <strong>${count(list)}</strong>`;

  for (const btn of document.querySelectorAll("#view button")) {
    btn.setAttribute("aria-pressed", btn.dataset.view === view);
  }
  const shelf = document.getElementById("shelf");
  shelf.classList.toggle("spines", view === "ryggar");
  shelf.innerHTML = list.map(view === "ryggar" ? spine : cover).join("");

  document.getElementById("years").innerHTML = years.map((y) =>
    `<a href="#${y}"${y === year ? ' aria-current="page"' : ""}>${y}</a>`).join("");
}

// Visar böckerna du vill läsa, senast tillagda först
function showWant() {
  const list = books.filter((b) => b.want);
  document.getElementById("lead").innerHTML = `<strong>${count(list)}</strong> att läsa`;
  document.getElementById("shelf").innerHTML = list.length
    ? list.map(cover).join("")
    : '<li class="empty">Listan är tom än.</li>';
}

const count = (list) => `${list.length} ${list.length === 1 ? "bok" : "böcker"}`;
const show = () => (window.wantPage ? showWant() : showRead());

// En sparad ändring når sajten först efter någon minut. Under tiden minns webbläsaren den
// nya listan, så att den syns direkt även om du laddar om eller byter sida.
const RECENT = "bocker-nyss";
const RECENT_MS = 5 * 60 * 1000;
const newCovers = new Map(); // omslag som nyss sparats: bokens id → bilden
function rememberList(list) {
  try {
    localStorage.setItem(RECENT, JSON.stringify({ time: Date.now(), list, covers: [...newCovers] }));
  } catch {
    try { localStorage.removeItem(RECENT); } catch {} // får inte plats: visa sajtens version i stället
  }
}
function recentList() {
  try {
    const recent = JSON.parse(localStorage.getItem(RECENT));
    if (recent && Date.now() - recent.time < RECENT_MS) {
      for (const [id, image] of recent.covers) newCovers.set(id, image);
      return recent.list;
    }
    localStorage.removeItem(RECENT);
  } catch {}
  return null;
}
function setBooks(list) {
  books = list.map((b) => (newCovers.has(b.id) ? { ...b, cover: newCovers.get(b.id) } : b));
  show();
}

fetch("/bocker/books.json")
  .then((res) => res.json())
  .then((data) => setBooks(recentList() ?? data))
  .catch(() => { document.getElementById("lead").textContent = "Kunde inte läsa böckerna."; });
if (!window.wantPage) {
  window.addEventListener("hashchange", () => { show(); window.scrollTo(0, 0); });
  document.getElementById("view").addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    view = btn.dataset.view;
    try { localStorage.setItem("bocker-vy", view); } catch {}
    show();
  });
}
