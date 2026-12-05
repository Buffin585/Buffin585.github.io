// "Spara som bild": ritar årets böcker som en JPEG för Instagram (1080 × 1350, stående 4:5).
// Allt görs i webbläsaren med en <canvas>. Omslagen hämtas från Goodreads,
// som tillåter att bilderna ritas in (CORS).
(function () {
  const W = 1080;
  const H = 1350;
  const PAD = 64;            // marginal runt hela bilden
  const TOP = 236;           // där omslagen börjar (rubriken ovanför)
  const BOTTOM = H - 60;     // där omslagen slutar
  const GAP = 18;            // avstånd mellan omslagen
  const ACCENT = "#ffa25c";
  const TEXT = "#f6f1ec";
  const MUTED = "rgba(246, 241, 236, 0.62)";
  const LABEL = 0.46;        // höjd för titel (upp till två rader) + författare, i andel av omslagets bredd
  const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

  const button = document.getElementById("export");

  // Laddar en bild. Svarar med null om den inte går att hämta.
  function loadImage(src, cors) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // Hur många kolumner ger störst omslag när alla böcker ska få plats?
  function layout(count) {
    const areaW = W - PAD * 2;
    const areaH = BOTTOM - TOP;
    let best = null;
    for (let cols = 1; cols <= count; cols++) {
      const rows = Math.ceil(count / cols);
      // Varje cell = omslag (2:3) + text under (titel och författare)
      const fromWidth = (areaW - GAP * (cols - 1)) / cols;
      const fromHeight = (areaH - GAP * (rows - 1)) / rows / (1.5 + LABEL);
      const coverW = Math.min(fromWidth, fromHeight);
      if (!best || coverW > best.coverW) best = { cols, rows, coverW };
    }
    best.coverH = best.coverW * 1.5;
    best.labelH = best.coverW * LABEL;
    return best;
  }

  // Rundade hörn
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Kortar av texten med "…" om den inte får plats på bredden
  function fit(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth) t = t.slice(0, -1);
    return t.trimEnd() + "…";
  }

  // Delar upp texten på högst maxLines rader. Sista raden kortas med "…" vid behov.
  function wrap(ctx, text, maxWidth, maxLines) {
    const words = text.split(" ");
    const lines = [];
    let line = "";
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width <= maxWidth || !line) {
        line = test;
      } else if (lines.length < maxLines - 1) {
        lines.push(line);
        line = words[i];
      } else {
        line = [line, ...words.slice(i)].join(" "); // resten kortas med "…" nedan
        break;
      }
    }
    lines.push(fit(ctx, line, maxWidth));
    return lines;
  }

  // Ritar en bild så att den fyller rutan (som object-fit: cover)
  function drawCover(ctx, img, x, y, w, h) {
    const scale = Math.max(w / img.width, h / img.height);
    const sw = w / scale;
    const sh = h / scale;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  }

  // Bok utan omslag: titeln på en tom ruta, radbruten
  function drawPlaceholder(ctx, title, x, y, w, h) {
    ctx.fillStyle = "#26201c";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = TEXT;
    const size = Math.max(12, w * 0.11);
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.textAlign = "center";
    const words = title.split(" ");
    const lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > w * 0.84 && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    lines.push(line);
    const shown = lines.slice(0, 5);
    const startY = y + h / 2 - ((shown.length - 1) * size * 1.2) / 2;
    shown.forEach((l, i) => ctx.fillText(l, x + w / 2, startY + i * size * 1.2 + size * 0.35));
  }

  async function render(year, books) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // Bakgrund: solnedgångsbilden från startsidan, kraftigt mörkad
    ctx.fillStyle = "#1c1714";
    ctx.fillRect(0, 0, W, H);
    const bg = await loadImage("/images/bakgrund.jpg", false);
    if (bg) {
      drawCover(ctx, bg, 0, 0, W, H);
      const shade = ctx.createLinearGradient(0, 0, 0, H);
      shade.addColorStop(0, "rgba(20, 16, 14, 0.55)");
      shade.addColorStop(0.35, "rgba(20, 16, 14, 0.82)");
      shade.addColorStop(1, "rgba(20, 16, 14, 0.92)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, H);
    }

    // Rubrik
    ctx.textAlign = "left";
    ctx.fillStyle = ACCENT;
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText("MINA BÖCKER", PAD, 104);
    ctx.fillStyle = TEXT;
    ctx.font = `800 92px ${FONT}`;
    ctx.fillText(`Lästa ${year}`, PAD - 4, 192);

    // Omslagen
    const L = layout(books.length);
    const gridW = L.cols * L.coverW + (L.cols - 1) * GAP;
    const gridH = L.rows * (L.coverH + L.labelH) + (L.rows - 1) * GAP;
    const left = (W - gridW) / 2;
    const top = TOP + (BOTTOM - TOP - gridH) / 2;
    const covers = await Promise.all(books.map((b) => loadImage(b.cover, true)));

    books.forEach((b, i) => {
      const col = i % L.cols;
      const row = Math.floor(i / L.cols);
      const x = left + col * (L.coverW + GAP);
      const y = top + row * (L.coverH + L.labelH + GAP);
      const r = Math.max(3, L.coverW * 0.025);

      // Skugga under boken
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = "#26201c";
      roundRect(ctx, x, y, L.coverW, L.coverH, r);
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRect(ctx, x, y, L.coverW, L.coverH, r);
      ctx.clip();
      if (covers[i]) drawCover(ctx, covers[i], x, y, L.coverW, L.coverH);
      else drawPlaceholder(ctx, b.title, x, y, L.coverW, L.coverH);
      ctx.restore();

      // Titel och författare under omslaget
      ctx.textAlign = "center";
      const size = Math.max(11, L.coverW * 0.105);
      ctx.fillStyle = TEXT;
      ctx.font = `700 ${size}px ${FONT}`;
      const titleLines = wrap(ctx, b.title, L.coverW, 2);
      titleLines.forEach((t, n) => ctx.fillText(t, x + L.coverW / 2, y + L.coverH + size * (1.45 + n * 1.2)));
      ctx.fillStyle = MUTED;
      ctx.font = `500 ${size * 0.9}px ${FONT}`;
      ctx.fillText(fit(ctx, b.author, L.coverW), x + L.coverW / 2, y + L.coverH + size * (2.65 + (titleLines.length - 1) * 1.2));
    });

    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  }

  // Telefon: öppna dela-menyn (Instagram, Spara bild …). Dator: ladda ner filen.
  async function saveOrShare(blob, name) {
    const file = new File([blob], name, { type: "image/jpeg" });
    const phone = matchMedia("(pointer: coarse)").matches;
    if (phone && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (e) {
        if (e.name === "AbortError") return; // du stängde dela-menyn
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  button.addEventListener("click", async () => {
    const year = window.shownYear;
    const books = window.shownBooks || [];
    if (!books.length) return;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "Skapar bild…";
    try {
      const blob = await render(year, books);
      await saveOrShare(blob, `bocker-${year}.jpg`);
    } catch (e) {
      alert("Kunde inte skapa bilden. Försök igen om en stund.");
      console.error(e);
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });

  // För test: window.renderBooksImage(2026) ger bilden utan att spara den
  window.renderBooksImage = (year = window.shownYear) => render(year, window.shownBooks || []);
})();
