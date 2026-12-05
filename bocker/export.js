// "Spara som bild" för Mina böcker: årets omslag med titel och författare.
// Själva ritandet sköts av /bildexport.js (gemensamt med Fågelskådning).
function bookImageOptions() {
  const year = window.shownYear;
  return {
    filename: `bocker-${year}.jpg`,
    kicker: "MINA BÖCKER",
    title: `Lästa ${year}`,
    ratio: 1.5, // bokomslag är 2:3
    items: (window.shownBooks || []).map((b) => ({ src: b.cover, line1: b.title, line2: b.author })),
  };
}

Bildexport.attach(document.getElementById("export"), bookImageOptions);
