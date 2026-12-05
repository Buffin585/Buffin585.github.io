// "Spara som bild" för Fågelskådning: årets arter med foto, namn och latinskt namn.
// Själva ritandet sköts av /bildexport.js (gemensamt med Mina böcker).
// Eget foto används om det finns, annars fotot från iNaturalist. iNaturalist-fotona
// är licensierade (CC BY) och kräver att fotografen nämns – därför sidfoten.
function birdImageOptions() {
  const year = window.shownYear;
  const birds = window.shownBirds || [];
  const photographers = new Set();
  const items = birds.map((b) => {
    if (b.ownPhoto) return { src: new URL(b.ownPhoto, location.href).href, line1: b.sp.name, line2: b.sp.latin, italic2: true };
    if (b.sp.photo) {
      // "(c) Roy Lowry, some rights reserved (CC BY)…" → "Roy Lowry"
      const who = b.sp.photo.credit.match(/^\(c\)\s*([^,]+)/)?.[1] ?? b.sp.photo.credit.match(/uploaded by (.+)$/)?.[1];
      if (who) photographers.add(who.trim());
    }
    return { src: b.sp.photo?.url, line1: b.sp.name, line2: b.sp.latin, italic2: true };
  });
  return {
    filename: `faglar-${year}.jpg`,
    kicker: "FÅGELSKÅDNING",
    title: `Sedda ${year}`,
    ratio: 1, // fyrkantiga foton
    items,
    footer: photographers.size ? `Foton via iNaturalist: ${[...photographers].join(", ")}` : "",
  };
}

Bildexport.attach(document.getElementById("export"), birdImageOptions);
