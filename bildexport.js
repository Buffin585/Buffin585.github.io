// Gemensam "Spara som bild" för duomilia.se (Mina böcker, Fågelskådning).
// Ritar en JPEG för Instagram (1080 × 1350, stående 4:5) med en rubrik och ett
// rutnät av bilder med två textrader under. Allt görs i webbläsaren med en <canvas>.
// Bilderna måste tillåta att de ritas in (CORS) – Goodreads och iNaturalist gör det.
//
// Användning på en sida:
//   Bildexport.attach(knapp, () => ({
//     filename: "bocker-2026.jpg",
//     kicker: "MINA BÖCKER",            // liten orange rad överst
//     title: "Lästa 2026",              // stor rubrik
//     ratio: 1.5,                       // bildernas höjd / bredd (1.5 = bokomslag, 1 = fyrkant)
//     items: [{ src, line1, line2, italic2 }],
//     footer: "Foton: …",               // valfri liten rad längst ner
//   }));
window.Bildexport = (function () {
  const W = 1080;
  const H = 1350;
  const PAD = 64;            // marginal runt hela bilden
  const TOP = 236;           // där rutnätet börjar (rubriken ovanför)
  const GAP = 18;            // avstånd mellan bilderna
  const LABEL = 0.46;        // höjd för text under bilden (upp till tre rader), i andel av bildens bredd
  const ACCENT = "#ffa25c";
  const TEXT = "#f6f1ec";
  const MUTED = "rgba(246, 241, 236, 0.62)";
  const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

  // Laddar en bild. Svarar med null om den inte går att hämta.
  function loadImage(src, cors = true) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // Hur många kolumner ger störst bilder när alla ska få plats?
  function layout(count, ratio, bottom) {
    const areaW = W - PAD * 2;
    const areaH = bottom - TOP;
    let best = null;
    for (let cols = 1; cols <= count; cols++) {
      const rows = Math.ceil(count / cols);
      const fromWidth = (areaW - GAP * (cols - 1)) / cols;
      const fromHeight = (areaH - GAP * (rows - 1)) / rows / (ratio + LABEL);
      const w = Math.min(fromWidth, fromHeight);
      if (!best || w > best.w) best = { cols, rows, w };
    }
    // Inte större än nödvändigt när det bara är några få bilder
    best.w = Math.min(best.w, 520);
    best.h = best.w * ratio;
    best.labelH = best.w * LABEL;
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
    const words = String(text).split(" ");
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

  // Saknas bilden: texten på en tom ruta
  function drawPlaceholder(ctx, text, x, y, w, h) {
    ctx.fillStyle = "#26201c";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = TEXT;
    const size = Math.max(12, w * 0.11);
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.textAlign = "center";
    const lines = wrap(ctx, text, w * 0.84, 5);
    const startY = y + h / 2 - ((lines.length - 1) * size * 1.2) / 2;
    lines.forEach((l, i) => ctx.fillText(l, x + w / 2, startY + i * size * 1.2 + size * 0.35));
  }

  async function render({ kicker, title, items, ratio = 1.5, footer = "" }) {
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
    ctx.fillText(kicker, PAD, 104);
    ctx.fillStyle = TEXT;
    ctx.font = `800 92px ${FONT}`;
    ctx.fillText(title, PAD - 4, 192);

    // Sidfot (t.ex. fotografernas namn): högst två rader längst ner
    let bottom = H - 60;
    if (footer) {
      ctx.font = `500 20px ${FONT}`;
      const lines = wrap(ctx, footer, W - PAD * 2, 2);
      ctx.textAlign = "center";
      ctx.fillStyle = MUTED;
      lines.forEach((l, i) => ctx.fillText(l, W / 2, H - 36 - (lines.length - 1 - i) * 26));
      bottom = H - 60 - lines.length * 26;
    }

    // Rutnätet
    const L = layout(items.length, ratio, bottom);
    const gridW = L.cols * L.w + (L.cols - 1) * GAP;
    const gridH = L.rows * (L.h + L.labelH) + (L.rows - 1) * GAP;
    const left = (W - gridW) / 2;
    const top = TOP + (bottom - TOP - gridH) / 2;
    const images = await Promise.all(items.map((it) => loadImage(it.src)));

    items.forEach((it, i) => {
      const col = i % L.cols;
      const row = Math.floor(i / L.cols);
      // Sista raden centreras om den inte är full
      const inRow = row === L.rows - 1 ? items.length - row * L.cols : L.cols;
      const rowLeft = left + ((L.cols - inRow) * (L.w + GAP)) / 2;
      const x = rowLeft + col * (L.w + GAP);
      const y = top + row * (L.h + L.labelH + GAP);
      const r = Math.max(3, L.w * 0.025);

      // Skugga under bilden
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = "#26201c";
      roundRect(ctx, x, y, L.w, L.h, r);
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRect(ctx, x, y, L.w, L.h, r);
      ctx.clip();
      if (images[i]) drawCover(ctx, images[i], x, y, L.w, L.h);
      else drawPlaceholder(ctx, it.line1, x, y, L.w, L.h);
      ctx.restore();

      // Två textrader under bilden (den första får gå över två rader)
      ctx.textAlign = "center";
      const size = Math.max(11, Math.min(L.w * 0.105, 30));
      ctx.fillStyle = TEXT;
      ctx.font = `700 ${size}px ${FONT}`;
      const first = wrap(ctx, it.line1, L.w, 2);
      first.forEach((t, n) => ctx.fillText(t, x + L.w / 2, y + L.h + size * (1.45 + n * 1.2)));
      if (it.line2) {
        ctx.fillStyle = MUTED;
        ctx.font = `${it.italic2 ? "italic " : ""}500 ${size * 0.9}px ${FONT}`;
        ctx.fillText(fit(ctx, it.line2, L.w), x + L.w / 2, y + L.h + size * (2.65 + (first.length - 1) * 1.2));
      }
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

  // Kopplar en knapp: getOptions() ger vad som ska ritas just nu
  function attach(button, getOptions) {
    button.addEventListener("click", async () => {
      const options = getOptions();
      if (!options || !options.items.length) return;
      const label = button.textContent;
      button.disabled = true;
      button.textContent = "Skapar bild…";
      try {
        const blob = await render(options);
        await saveOrShare(blob, options.filename);
      } catch (e) {
        alert("Kunde inte skapa bilden. Försök igen om en stund.");
        console.error(e);
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  }

  return { render, attach };
})();
