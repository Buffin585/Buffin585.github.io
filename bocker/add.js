// "Lägg till ny bok" för Mina böcker: visar formuläret och sparar boken i books.json på GitHub.
// Väljer du ett omslag förminskas det och sparas i mappen bocker/omslag/.
//
// Du behöver en egen GitHub-nyckel (fine-grained token) som bara får ändra innehållet i det här repot.
// Nyckeln klistras in på sidan och sparas i webbläsaren, aldrig i koden.
(function () {
  const API = "https://api.github.com/repos/Buffin585/Buffin585.github.io/contents/";
  const BOOKS = "bocker/books.json";
  const KEY = "bocker-github-nyckel";
  const COVER_WIDTH = 500; // pixlar, räcker för skärpa även i "Spara som bild"

  const dialog = document.getElementById("add-dialog");
  const form = document.getElementById("add-form");
  const keyBox = document.getElementById("add-key");
  const message = document.getElementById("add-message");
  const saveBtn = document.getElementById("add-save");
  const status = document.getElementById("add-status");
  const preview = document.getElementById("add-preview");
  const field = (name) => form.elements[name];

  const getKey = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const setKey = (key) => { try { key ? localStorage.setItem(KEY, key) : localStorage.removeItem(KEY); } catch {} };

  // Nyckelfältet visas bara tills en nyckel har sparats
  function showKeyBox() {
    const hasKey = Boolean(getKey());
    keyBox.hidden = hasKey;
    field("key").required = !hasKey;
    document.getElementById("add-forget").hidden = !hasKey;
  }

  // Dagens datum som ÅÅÅÅ-MM-DD (sv-SE skriver datum så)
  const today = () => new Date().toLocaleDateString("sv-SE");

  let bookId = null;
  let cover = null; // valt omslag: { dataUrl, colors }
  let coverJob = Promise.resolve(); // pågående förminskning, så att Spara kan vänta på den
  const newCovers = new Map(); // omslag som sparats sedan sidan laddades
  const setCover = (value) => {
    cover = value;
    preview.hidden = !value;
    if (value) preview.src = value.dataUrl; else preview.removeAttribute("src");
  };
  document.getElementById("add").addEventListener("click", () => {
    form.reset();
    // Samma id tills boken är sparad, så att ett nytt försök inte ger dubbletter
    bookId = `egen-${Date.now()}`;
    setCover(null);
    field("read").value = field("read").max = today();
    message.textContent = "";
    status.textContent = "";
    showKeyBox();
    dialog.showModal();
    field("title").focus();
  });
  document.getElementById("add-cancel").addEventListener("click", () => dialog.close());
  // Stäng inte med Esc mitt i en sparning
  dialog.addEventListener("cancel", (e) => { if (saveBtn.disabled) e.preventDefault(); });
  document.getElementById("add-forget").addEventListener("click", () => {
    setKey(null);
    showKeyBox();
    message.textContent = "Nyckeln är borttagen från den här webbläsaren.";
  });

  field("cover").addEventListener("change", () => {
    const file = field("cover").files[0];
    setCover(null);
    message.textContent = "";
    coverJob = !file ? Promise.resolve() : prepareCover(file).then(
      (value) => { if (field("cover").files[0] === file) setCover(value); },
      () => {
        if (field("cover").files[0] !== file) return;
        field("cover").value = "";
        message.textContent = "Bilden går inte att läsa. Prova en JPG- eller PNG-bild.";
      });
  });

  function draw(image, width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; // bakom genomskinliga bilder
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, width, height);
    return canvas;
  }

  // Förminskar bilden till en JPG och tar fram färger till ryggvyn
  async function prepareCover(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const width = Math.min(COVER_WIDTH, img.naturalWidth);
      const canvas = draw(img, width, Math.round((width * img.naturalHeight) / img.naturalWidth));
      return { dataUrl: canvas.toDataURL("image/jpeg", 0.85), colors: coverColors(canvas) };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Omslagets huvudfärg och en som skiljer sig tydligt. Samma metod som scripts/cover-colors.js.
  function coverColors(canvas) {
    const { data } = draw(canvas, 60, 90).getContext("2d").getImageData(0, 0, 60, 90);
    const groups = new Map();
    for (let i = 0; i < data.length; i += 4) {
      const p = [data[i], data[i + 1], data[i + 2]];
      const key = p.map((v) => Math.floor(v / 40)).join();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    const saturation = (c) => (Math.max(...c) ? 1 - Math.min(...c) / Math.max(...c) : 0);
    const ranked = [...groups.values()]
      .map((pixels) => {
        const color = [0, 1, 2].map((i) => Math.round(pixels.reduce((sum, p) => sum + p[i], 0) / pixels.length));
        return { color, score: pixels.length * (0.35 + saturation(color)) };
      })
      .sort((a, b) => b.score - a.score);
    const first = ranked[0].color;
    const second = ranked.find((g) => g.color.reduce((d, v, i) => d + Math.abs(v - first[i]), 0) > 120);
    return [first, second?.color].filter(Boolean).map((c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join(""));
  }

  // Gör om formuläret till en bok med samma fält som de andra i books.json
  function readForm() {
    const fullTitle = field("title").value.trim();
    const read = field("read").value;
    return {
      id: bookId,
      title: fullTitle.split(/:\s/)[0], // kort titel, utan undertitel
      fullTitle,
      series: null,
      author: field("author").value.trim(),
      published: Number(field("published").value) || null,
      pages: Number(field("pages").value) || null,
      rating: Number(field("rating").value) || null,
      read,
      year: Number(read.slice(0, 4)),
      isbn: null,
      cover: cover ? `/bocker/omslag/${bookId}.jpg` : null,
      avg: null,
      genres: [],
      ...(cover && { colors: cover.colors }),
    };
  }

  // GitHub skickar filer som base64. De här två klarar även å, ä och ö.
  const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  const encode = (text) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(""));

  async function github(key, path, options = {}) {
    let res;
    try {
      res = await fetch(API + path, {
        ...options,
        cache: "no-store",
        headers: { Authorization: `Bearer ${key}`, Accept: "application/vnd.github+json" },
      });
    } catch {
      throw new Error("Fick ingen kontakt med GitHub. Försök igen.");
    }
    if (res.ok) return res.json();
    const err = new Error({
      401: "GitHub godkänner inte nyckeln. Den kan vara fel eller ha gått ut.",
      403: "Nyckeln får inte ändra böckerna. Den behöver rätten Contents: Read and write.",
      404: "Nyckeln kommer inte åt repot Buffin585.github.io.",
    }[res.status] ?? `Något gick fel hos GitHub (${res.status}). Försök igen.`);
    err.status = res.status;
    throw err;
  }

  // Sparar omslaget som en egen fil. Finns den redan (från ett avbrutet försök) skrivs den över.
  async function saveCover(book, image, key) {
    const path = book.cover.slice(1);
    const existing = await github(key, path).catch((err) => {
      if (err.status === 404) return null;
      throw err;
    });
    await github(key, path, {
      method: "PUT",
      body: JSON.stringify({
        message: `Omslag: ${book.title}`,
        content: image.dataUrl.split(",")[1],
        sha: existing?.sha,
        branch: "main",
      }),
    });
  }

  // Hämtar den senaste listan, lägger till boken och sparar. Returnerar den nya listan.
  async function save(book, image, key, retry = true) {
    const file = await github(key, BOOKS);
    const list = JSON.parse(decode(file.content));
    if (list.some((b) => b.id === book.id)) return list; // sparades redan vid förra försöket
    const next = [book, ...list].sort((a, b) => b.read.localeCompare(a.read));
    // En bok per rad, precis som scripts/books.js skriver filen
    const text = "[\n" + next.map((b) => JSON.stringify(b)).join(",\n") + "\n]\n";
    try {
      if (image) await saveCover(book, image, key); // omslaget först, så att boken aldrig pekar på en bild som saknas
      await github(key, BOOKS, {
        method: "PUT",
        body: JSON.stringify({ message: `Ny bok: ${book.title}`, content: encode(text), sha: file.sha, branch: "main" }),
      });
    } catch (err) {
      // 409: någon annan ändring hann före. Hämta om och försök en gång till.
      if (err.status === 409 && retry) return save(book, image, key, false);
      throw err;
    }
    return next;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (saveBtn.disabled) return;
    if (!field("title").value.trim() || !field("author").value.trim()) {
      message.textContent = "Fyll i både titel och författare.";
      return;
    }
    const key = getKey() || field("key").value.trim();
    const cancelBtn = document.getElementById("add-cancel");
    saveBtn.disabled = cancelBtn.disabled = true;
    message.textContent = "Sparar…";
    try {
      await coverJob;
      if (field("cover").files.length === 0 && message.textContent !== "Sparar…") return; // bilden gick inte att läsa
      const book = readForm();
      const image = cover;
      const list = await save(book, image, key);
      // Omslaget når sajten först om någon minut, så visa den valda bilden så länge.
      // "books" och "show" finns i index.html.
      if (image) newCovers.set(book.id, image.dataUrl);
      books = list.map((b) => (newCovers.has(b.id) ? { ...b, cover: newCovers.get(b.id) } : b));
      setKey(key); // spara nyckeln först när den har fungerat
      dialog.close();
      history.replaceState(null, "", `#${book.year}`);
      show();
      status.textContent = `”${book.title}” är sparad. Det kan ta någon minut innan den syns om du laddar om sidan.`;
    } catch (err) {
      if (err.status === 401) { setKey(null); showKeyBox(); }
      message.textContent = err.message;
    } finally {
      saveBtn.disabled = cancelBtn.disabled = false;
    }
  });
})();
