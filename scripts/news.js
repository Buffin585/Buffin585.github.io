// Hämtar de senaste nyhetsrubrikerna och sparar dem i news.json, som startsidan visar.
//
// Kör:  node scripts/news.js
// Körs varje timme av .github/workflows/news.yml.
//
// Bara rubrik, länk och tid sparas, aldrig artikeltexten. Svarar en källa inte
// ligger dess gamla rubriker kvar.
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const OUT_FILE = "news.json";
const COUNT = 5;
const SOURCES = {
  sweden: "https://www.svt.se/nyheter/inrikes/rss.xml",
  world: "https://feeds.bbci.co.uk/news/world/rss.xml",
};

// "&amp;" → "&" och så vidare. &amp; sist, så att "&amp;lt;" inte avkodas två gånger.
const NAMED = { lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const codePoint = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");
const decode = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => codePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => codePoint(Number(n)))
  .replace(/&(lt|gt|quot|apos|nbsp);/g, (_, n) => NAMED[n])
  .replace(/&amp;/g, "&");

// Texten i en tagg, med eller utan <![CDATA[...]]> runt
function text(item, tag) {
  const raw = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1].trim() ?? "";
  const cdata = raw.match(/^<!\[CDATA\[([\s\S]*)\]\]>$/);
  return (cdata ? cdata[1] : decode(raw)).replace(/\s+/g, " ").trim();
}

// Plockar ut de senaste nyheterna ur ett RSS-flöde
export function parseFeed(xml) {
  const seen = new Set();
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)]
    .map(([item]) => {
      const time = new Date(text(item, "pubDate"));
      const link = text(item, "link").split("?")[0]; // utan spårning
      return { title: text(item, "title"), link, time };
    })
    .filter((n) => n.title && n.link.startsWith("https://") && !Number.isNaN(n.time.getTime()))
    .sort((a, b) => b.time - a.time)
    .filter((n) => !seen.has(n.link) && seen.add(n.link))
    .slice(0, COUNT)
    .map((n) => ({ ...n, time: n.time.toISOString() }));
}

async function fetchFeed(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const news = parseFeed(await res.text());
  if (news.length === 0) throw new Error("inga nyheter i flödet");
  return news;
}

async function main() {
  const news = fs.existsSync(OUT_FILE) ? JSON.parse(fs.readFileSync(OUT_FILE, "utf8")) : {};
  let failed = 0;
  await Promise.all(Object.entries(SOURCES).map(async ([name, url]) => {
    try {
      news[name] = await fetchFeed(url);
      console.log(`${name}: ${news[name].length} rubriker, senast ${news[name][0].time}`);
    } catch (err) {
      failed++;
      console.log(`::warning::${name}: kunde inte hämtas (${err.message}), de gamla rubrikerna ligger kvar`);
    }
  }));
  if (failed === Object.keys(SOURCES).length) throw new Error("Ingen nyhetskälla svarade.");
  const { sweden = [], world = [] } = news; // alltid samma ordning i filen
  fs.writeFileSync(OUT_FILE, JSON.stringify({ sweden, world }, null, 1) + "\n");
}

// Kör bara när filen startas direkt, inte när ett test importerar den
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((err) => {
    console.error(`::error::${err.message}`);
    process.exitCode = 1;
  });
}
