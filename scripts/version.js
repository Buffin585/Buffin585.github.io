// Ger startsidans och boksidornas skript och stilmall en version i adressen, t.ex. add.js?v=1a2b3c4d.
// Webbläsaren sparar filer i tio minuter. Utan version kan den blanda en ny sida med ett
// gammalt skript, och då slutar knapparna fungera.
//
// Kör innan du publicerar ändringar i startsidan eller bocker/:  node scripts/version.js
import fs from "node:fs";
import { createHash } from "node:crypto";

const PAGES = ["index.html", "bocker/index.html", "bocker/vill-lasa/index.html"];

for (const page of PAGES) {
  const html = fs.readFileSync(page, "utf8");
  const next = html.replace(/(src|href)="\/([\w/-]+\.(?:js|css))(?:\?v=\w+)?"/g, (_, attr, file) => {
    const version = createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 8);
    return `${attr}="/${file}?v=${version}"`;
  });
  if (next !== html) fs.writeFileSync(page, next);
  console.log(`${page}: ${next === html ? "oförändrad" : "uppdaterad"}`);
}
