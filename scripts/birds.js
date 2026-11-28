// Gör om faglar/observationer.txt till faglar/birds.json, som sidan /faglar/ visar.
//
// Kör:  node scripts/birds.js
//
// För varje ny art hämtas:
//  - iNaturalist: svenskt och latinskt namn + ett foto med fri licens
//  - svenska Wikipedia: en kort beskrivning
// Arter som redan slagits upp sparas i birds.json och hämtas inte igen.
import fs from "node:fs";

const IN = "faglar/observationer.txt";
const OUT = "faglar/birds.json";
const HEADERS = { "User-Agent": "duomilia.se fågelsida (personlig)" };

// 1. Läs observationerna: "2026-11-28; Rödhake; Hagaparken"
const observations = fs
  .readFileSync(IN, "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"))
  .map((line, i) => {
    // Fjärde fältet (valfritt) är ett eget foto, t.ex. foton/2026-11-28-rodhake-x7k2.jpg
    const [date, name, place, photo] = line.split(";").map((s) => s.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !name) {
      console.log(`  Hoppar över rad som inte ser ut som "datum; art; plats; foto": ${line}`);
      return null;
    }
    return { date, name, place: place || null, photo: photo || null };
  })
  .filter(Boolean);

// 2. Arter vi redan känner till (nyckel: namnet i små bokstäver, så som du skrev det)
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { species: {} };
const species = old.species;
const key = (name) => name.toLowerCase();

// Licenser i den ordning vi föredrar dem. Helt fria först, sedan "ej kommersiellt".
const LICENSES = ["cc0", "cc-by", "cc-by-sa", "cc-by-nc", "cc-by-nc-sa"];

async function getJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function lookup(name) {
  // Sök fågelart på svenskt namn. Välj exakt träff om det finns (havsörn ≠ vithövdad havsörn).
  const q = new URLSearchParams({ q: name, locale: "sv", iconic_taxa: "Aves", rank: "species", per_page: "10" });
  const { results } = await getJson(`https://api.inaturalist.org/v1/taxa?${q}`);
  if (!results.length) return null;
  const hit = results.find((t) => t.preferred_common_name?.toLowerCase() === key(name)) ?? results[0];

  // Hela arten med alla foton, välj det med friast licens
  const [taxon] = (await getJson(`https://api.inaturalist.org/v1/taxa/${hit.id}?locale=sv`)).results;
  const photos = (taxon.taxon_photos ?? []).map((p) => p.photo).filter((p) => LICENSES.includes(p.license_code));
  photos.sort((a, b) => LICENSES.indexOf(a.license_code) - LICENSES.indexOf(b.license_code));
  const photo = photos[0];

  // Kort beskrivning från svenska Wikipedia
  const svName = taxon.preferred_common_name ?? name;
  let wiki = null;
  for (const title of [svName, taxon.name]) {
    try {
      const page = await getJson(`https://sv.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
      if (page.type === "standard") {
        wiki = { text: page.extract, url: page.content_urls.desktop.page };
        break;
      }
    } catch {}
  }

  return {
    name: svName.charAt(0).toUpperCase() + svName.slice(1),
    latin: taxon.name,
    inat: `https://www.inaturalist.org/taxa/${taxon.id}`,
    photo: photo ? { url: photo.medium_url, credit: photo.attribution } : null,
    wiki,
  };
}

// 3. Slå upp nya arter, en i taget
const names = [...new Set(observations.map((o) => o.name))];
const unknown = [];
for (const name of names) {
  if (species[key(name)]) continue;
  try {
    const info = await lookup(name);
    if (info) {
      species[key(name)] = info;
      console.log(`  ${name} → ${info.name} (${info.latin})${info.photo ? "" : ", inget fritt foto"}`);
    } else {
      unknown.push(name);
    }
  } catch (err) {
    console.log(`  ${name}: kunde inte hämtas (${err.message}), försöker nästa gång`);
  }
  await new Promise((r) => setTimeout(r, 1000));
}

// 4. Spara: arterna + observationerna (nyast först)
const known = observations.filter((o) => species[key(o.name)]);
known.sort((a, b) => b.date.localeCompare(a.date));
const data = {
  species,
  observations: known.map((o) => ({ ...o, species: key(o.name) })),
};
fs.writeFileSync(OUT, JSON.stringify(data, null, 1) + "\n");

const count = new Set(known.map((o) => key(o.name))).size;
console.log(`Klart: ${known.length} observationer, ${count} arter → ${OUT}`);
if (unknown.length) console.log(`Hittade inte: ${unknown.join(", ")} – kolla stavningen i ${IN}`);
