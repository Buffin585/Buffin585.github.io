// Gör om en Goodreads-export (CSV) till bocker/books.json, som sidan /bocker/ visar.
//
// Kör:  node scripts/books.js [sökväg till goodreads_library_export.csv]
// Utan sökväg tas den nyaste exporten i ../Boklistan/<datum>/.
//
// Exporten saknar omslag, andras betyg och genre. De hämtas från bokens
// sida på Goodreads, en bok i taget med paus emellan. Det som redan hämtats
// sparas i books.json, så nästa körning hämtar bara nya böcker.
//
// Bara publika fält skrivs ut – inte dina privata anteckningar i exporten.
import fs from "node:fs";
import path from "node:path";
import { coverColors } from "./cover-colors.js";

const OUT = "bocker/books.json";
const PAUSE_MS = 1500;

// 1. Hitta exporten
function newestExport() {
  const dir = "../Boklistan";
  const folders = fs.existsSync(dir) ? fs.readdirSync(dir).sort().reverse() : [];
  for (const f of folders) {
    const file = path.join(dir, f, "goodreads_library_export.csv");
    if (fs.existsSync(file)) return file;
  }
  return null;
}
const csvFile = process.argv[2] ?? newestExport();
if (!csvFile || !fs.existsSync(csvFile)) {
  console.error("Hittar ingen goodreads_library_export.csv. Ange sökvägen: node scripts/books.js <fil>");
  process.exit(1);
}
console.log(`Läser ${csvFile}`);

// 2. Läs CSV (fält kan ha citattecken, kommatecken och radbrytningar i sig)
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...data] = rows.filter((r) => r.length > 1);
  return data.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}
const rows = parseCsv(fs.readFileSync(csvFile, "utf8"));

// 3. Plocka ut lästa böcker med de fält sidan behöver
const clean = (s) => s.replace(/^="?|"$/g, ""); // ISBN ser ut som ="0141184388"
const exported = rows
  .filter((r) => r["Exclusive Shelf"] === "read")
  .map((r) => {
    // "Carl's Doomsday Scenario (Dungeon Crawler Carl, #2)" → titel + serie
    const m = r.Title.match(/^(.*?)\s*\(([^()]*),?\s*#([\d.]+)\)$/);
    const fullTitle = m ? m[1] : r.Title;
    const read = (r["Date Read"] || r["Date Added"]).replaceAll("/", "-");
    return {
      id: r["Book Id"],
      title: fullTitle.split(/:\s/)[0], // kort titel, utan undertitel
      fullTitle,
      series: m ? `${m[2].replace(/,$/, "")} #${m[3]}` : null,
      author: r.Author,
      published: Number(r["Original Publication Year"] || r["Year Published"]) || null,
      pages: Number(r["Number of Pages"]) || null, // ger ryggens tjocklek i ryggvyn
      rating: Math.round(Number(r["My Rating"])) || null,
      read,
      year: Number(read.slice(0, 4)),
      isbn: clean(r.ISBN13) || clean(r.ISBN) || null,
    };
  })
  .sort((a, b) => b.read.localeCompare(a.read));

// 4. Omslag, snittbetyg och genre från bokens sida på Goodreads
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : [];
// Böcker som redan finns i books.json lämnas som de är, eftersom du kan ha ändrat dem på sidan.
// Bara böcker som saknas läggs till. OBS: har du tagit bort en bok på sidan kommer den tillbaka
// om den finns kvar i exporten.
const known = new Set(old.map((b) => b.id));
const books = [...old, ...exported.filter((b) => !known.has(b.id))].sort((a, b) =>
  (b.read ?? "").localeCompare(a.read ?? "") || (b.want ?? "").localeCompare(a.want ?? "")); // "Vill läsa" (utan datum) sist
const GENERIC = ["Fiction", "Nonfiction", "Novels", "Audiobook", "Literature", "Book Club"];

async function details(id) {
  const res = await fetch(`https://www.goodreads.com/book/show/${id}`, {
    headers: { "User-Agent": "Mozilla/5.0 (personlig boksida)" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const ld = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  const data = ld ? JSON.parse(ld[1]) : {};
  const genres = [...html.matchAll(/"name":"([^"]+)","webUrl":"https:\/\/www\.goodreads\.com\/genres\//g)]
    .map((g) => g[1])
    .filter((g, i, all) => all.indexOf(g) === i && !GENERIC.includes(g));
  return {
    cover: data.image ?? null,
    avg: data.aggregateRating?.ratingValue ?? null,
    genres: genres.slice(0, 2),
  };
}

let fetched = 0;
for (const [i, b] of books.entries()) {
  if (b.cover !== undefined) continue; // redan hämtad
  try {
    Object.assign(b, await details(b.id));
    fetched++;
    console.log(`  ${i + 1}/${books.length} ${b.title}`);
  } catch (err) {
    console.log(`  ${i + 1}/${books.length} ${b.title}: kunde inte hämtas (${err.message}), försöker nästa gång`);
  }
  await new Promise((r) => setTimeout(r, PAUSE_MS));
}

// Färger till ryggvyn, för böcker som inte redan har dem
for (const b of books) {
  if (b.colors || !b.cover) continue;
  try {
    b.colors = await coverColors(b.cover);
  } catch (err) {
    console.log(`  ${b.title}: inga färger från omslaget (${err.message})`);
  }
}

// 5. Spara, en bok per rad så att ändringar syns tydligt i git
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, "[\n" + books.map((b) => JSON.stringify(b)).join(",\n") + "\n]\n");
const read = books.filter((b) => !b.want);
const years = [...new Set(read.map((b) => b.year))].join(", ");
console.log(`Klart: ${read.length} lästa böcker (${years}), ${fetched} nya hämtade från Goodreads → ${OUT}`);
