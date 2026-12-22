// Hämtar veckans löpning från Strava och sparar den i week.json,
// som alla kan läsa på https://duomilia.se/week.json.
//
// Bara km per dag, summa och antal pass sparas – inga platser, kartor eller puls.
// Körs varje timme av .github/workflows/week.yml. Nycklarna kommer från GitHub Secrets.

import fs from "node:fs";
import { pathToFileURL } from "node:url";

const OUT_FILE = "week.json";
const RUN_TYPES = ["Run", "TrailRun"];
const DAY_MS = 86_400_000;

// Datum och klockslag i Sverige, oavsett var datorn som kör skriptet står
const swedishClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  hourCycle: "h23",
});

function swedishParts(date) {
  const p = Object.fromEntries(swedishClock.formatToParts(date).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}:${p.second}` };
}

// "2026-12-22T07:00:00+01:00" (+02:00 på sommaren)
function swedishIso(date) {
  const { day, time } = swedishParts(date);
  const wholeSeconds = Math.floor(date.getTime() / 1000) * 1000;
  const offsetHours = (Date.parse(`${day}T${time}Z`) - wholeSeconds) / 3_600_000;
  return `${day}T${time}+${String(offsetHours).padStart(2, "0")}:00`;
}

// Måndagen i den svenska vecka som `now` ligger i, t.ex. "2026-12-21"
function mondayOf(now) {
  const today = new Date(swedishParts(now).day); // midnatt UTC, bara för att räkna dagar
  const daysSinceMonday = (today.getUTCDay() + 6) % 7; // söndag=0 → 6
  return new Date(today.getTime() - daysSinceMonday * DAY_MS).toISOString().slice(0, 10);
}

const toKm = (meters) => Math.round(meters / 100) / 10; // en decimal

// Räknar ihop veckan. Egen funktion så att den går att testa utan Strava.
export function summarizeWeek(activities, now = new Date()) {
  const weekStart = mondayOf(now);
  const meters = [0, 0, 0, 0, 0, 0, 0];
  let runs = 0;
  for (const a of activities) {
    if (!RUN_TYPES.includes(a.sport_type)) continue;
    const day = swedishParts(new Date(a.start_date)).day;
    const index = (Date.parse(day) - Date.parse(weekStart)) / DAY_MS;
    if (index < 0 || index > 6) continue; // en annan vecka
    meters[index] += a.distance;
    runs++;
  }
  return {
    weekStart,
    updated: swedishIso(now),
    totalKm: toKm(meters.reduce((sum, m) => sum + m, 0)),
    runs,
    days: meters.map(toKm),
  };
}

async function strava(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Strava svarade ${response.status}`);
  return response.json();
}

async function main() {
  const { STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN } = process.env;
  if (!STRAVA_CLIENT_ID || !STRAVA_CLIENT_SECRET || !STRAVA_REFRESH_TOKEN) {
    throw new Error("Strava-nycklar saknas. Lägg in dem som GitHub Secrets i det här repot.");
  }

  // 1. Byt refresh token mot en tillfällig åtkomstnyckel
  const token = await strava("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: STRAVA_CLIENT_ID,
      client_secret: STRAVA_CLIENT_SECRET,
      refresh_token: STRAVA_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  if (token.refresh_token !== STRAVA_REFRESH_TOKEN) {
    console.log("::warning::Strava har gett en ny refresh token. Kör `npm run auth` i SportHQ och uppdatera STRAVA_REFRESH_TOKEN i båda repona.");
  }

  // 2. Hämta passen. Ett dygns marginal före måndag, så att tidszonen inte spelar någon roll.
  const now = new Date();
  const after = Date.parse(mondayOf(now)) / 1000 - 86_400;
  const activities = await strava(
    `https://www.strava.com/api/v3/athlete/activities?per_page=200&after=${after}`,
    { headers: { Authorization: `Bearer ${token.access_token}` } },
  );

  // 3. Spara. Går något fel ovan kommer vi aldrig hit, och den gamla filen ligger kvar.
  const week = summarizeWeek(activities, now);
  fs.writeFileSync(OUT_FILE, JSON.stringify(week) + "\n");
  console.log(`Sparade ${OUT_FILE}:`, JSON.stringify(week));
}

// Kör bara när filen startas direkt, inte när ett test importerar den
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((err) => {
    console.error(`::error::${err.message}`);
    process.exitCode = 1;
  });
}
