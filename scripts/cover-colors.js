// Tar fram två färger ur varje bokomslag. Ryggvyn på /bocker/ använder dem.
//
// Kör:  node scripts/cover-colors.js
// Fyller i färger för de böcker i bocker/books.json som saknar dem.
// scripts/books.js gör samma sak för nya böcker, så oftast behövs inte det här.
//
// Omslaget förminskas med sips, som finns inbyggt i macOS. På andra datorer
// blir det inga färger, och då använder sidan sin egen palett i stället.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const mean = (pixels) => [0, 1, 2].map((i) => Math.round(pixels.reduce((sum, p) => sum + p[i], 0) / pixels.length));
const saturation = (c) => (Math.max(...c) ? 1 - Math.min(...c) / Math.max(...c) : 0);

// Läser alla pixlar ur en okomprimerad BMP-bild
function readBmp(buf) {
  const start = buf.readUInt32LE(10);
  const width = buf.readInt32LE(18);
  const height = Math.abs(buf.readInt32LE(22));
  const bytes = buf.readUInt16LE(28) / 8;
  const rowLength = Math.ceil((width * bytes) / 4) * 4;
  const pixels = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = start + y * rowLength + x * bytes;
      pixels.push([buf[o + 2], buf[o + 1], buf[o]]); // BMP lagrar blå, grön, röd
    }
  }
  return pixels;
}

// Ger t.ex. ["#085749", "#8ab192"]: omslagets huvudfärg och en som skiljer sig tydligt
export async function coverColors(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omslag-"));
  try {
    const jpg = path.join(dir, "omslag.jpg");
    const bmp = path.join(dir, "omslag.bmp");
    fs.writeFileSync(jpg, Buffer.from(await res.arrayBuffer()));
    execFileSync("sips", ["-s", "format", "bmp", "-z", "90", "60", jpg, "--out", bmp], { stdio: "ignore" });

    // Samla liknande pixlar i grupper. Stora och färgstarka grupper hamnar först.
    const groups = new Map();
    for (const p of readBmp(fs.readFileSync(bmp))) {
      const key = p.map((v) => Math.floor(v / 40)).join();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    const ranked = [...groups.values()]
      .map((pixels) => ({ color: mean(pixels), size: pixels.length }))
      .sort((a, b) => b.size * (0.35 + saturation(b.color)) - a.size * (0.35 + saturation(a.color)));
    const first = ranked[0].color;
    const second = ranked.find((g) => g.color.reduce((d, v, i) => d + Math.abs(v - first[i]), 0) > 120);
    return [first, second?.color].filter(Boolean).map(hex);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Bara när filen körs direkt, inte när books.js importerar funktionen ovan
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const FILE = "bocker/books.json";
  const books = JSON.parse(fs.readFileSync(FILE, "utf8"));
  let added = 0;
  for (const b of books) {
    if (b.colors || !b.cover) continue;
    try {
      b.colors = await coverColors(b.cover);
      added++;
    } catch (err) {
      console.log(`  ${b.title}: inga färger (${err.message})`);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  fs.writeFileSync(FILE, "[\n" + books.map((b) => JSON.stringify(b)).join(",\n") + "\n]\n");
  console.log(`Klart: färger till ${added} böcker → ${FILE}`);
}
