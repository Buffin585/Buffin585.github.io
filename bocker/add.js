// Lägg till, ändra och ta bort böcker i Mina böcker. Formuläret sparar i books.json på GitHub.
// Väljer du ett omslag förminskas det och sparas i mappen bocker/omslag/.
//
// Du behöver en egen GitHub-nyckel (fine-grained token) som bara får ändra innehållet i det här repot.
// Nyckeln klistras in på sidan och sparas i webbläsaren, aldrig i koden.
(function () {
  const API = "https://api.github.com/repos/Buffin585/Buffin585.github.io/contents/";
  const BOOKS = "bocker/books.json";
  const KEY = "bocker-github-nyckel";
  const COVER_WIDTH = 500; // pixlar, räcker för skärpa även i "Spara som bild"

  // Formuläret, gemensamt för Mina böcker och Vill läsa
  document.body.insertAdjacentHTML("beforeend", `
  <dialog class="add-dialog" id="add-dialog" aria-labelledby="add-heading">
    <form id="add-form" autocomplete="off">
      <h2 id="add-heading">Lägg till ny bok</h2>
      <label class="add-want"><input name="want" type="checkbox"> Vill läsa</label>
      <label>Titel <input name="title" required></label>
      <label>Författare <input name="author" required></label>
      <div class="add-pair">
        <label id="add-read">Läst klart <input name="read" type="date" required></label>
        <label id="add-rating">Mitt betyg
          <select name="rating">
            <option value="">Inget betyg</option>
            <option value="5">★★★★★</option>
            <option value="4">★★★★</option>
            <option value="3">★★★</option>
            <option value="2">★★</option>
            <option value="1">★</option>
          </select>
        </label>
        <label>Utgiven år (valfritt) <input name="published" type="number" min="1" max="2100" inputmode="numeric"></label>
        <label>Antal sidor (valfritt) <input name="pages" type="number" min="1" max="10000" inputmode="numeric"></label>
      </div>
      <div class="add-cover">
        <label><span id="add-cover-label">Omslag (valfritt)</span> <input name="cover" type="file" accept="image/*"></label>
        <img id="add-preview" alt="Omslag" hidden>
      </div>
      <div class="add-key" id="add-key">
        <p>Första gången på den här enheten behövs din GitHub-nyckel.
          <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Skapa en nyckel</a></p>
        <label>GitHub-nyckel <input name="key" type="password" autocomplete="off"></label>
      </div>
      <p class="add-message" id="add-message" role="alert"></p>
      <div class="add-actions">
        <button class="export add-delete" id="add-delete" type="button" hidden>Ta bort boken</button>
        <button class="export" id="add-cancel" type="button">Avbryt</button>
        <button class="export add" id="add-save" type="submit">Spara bok</button>
      </div>
      <button class="add-forget" id="add-forget" type="button">Glöm nyckeln på den här enheten</button>
    </form>
  </dialog>`);

  const dialog = document.getElementById("add-dialog");
  const form = document.getElementById("add-form");
  const keyBox = document.getElementById("add-key");
  const message = document.getElementById("add-message");
  const saveBtn = document.getElementById("add-save");
  const status = document.getElementById("add-status");
  const preview = document.getElementById("add-preview");
  const field = (name) => form.elements[name];

  const getKey = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const setKey = (key) => {
    try { key ? localStorage.setItem(KEY, key) : localStorage.removeItem(KEY); } catch {}
    showEditButtons();
  };
  // Pennorna på böckerna syns bara i webbläsare som har en nyckel
  const showEditButtons = () => document.getElementById("shelf").classList.toggle("can-edit", Boolean(getKey()));
  showEditButtons();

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
  let editing = null; // boken som ändras, eller null när en ny läggs till
  let before = null; // fälten som de såg ut när formuläret öppnades
  let coverPath = null; // var ett nytt omslag sparas
  let cover = null; // valt omslag: { dataUrl, colors }
  let coverJob = Promise.resolve(); // pågående förminskning, så att Spara kan vänta på den
  const setCover = (value) => {
    cover = value;
    preview.hidden = !value;
    if (value) preview.src = value.dataUrl; else preview.removeAttribute("src");
  };
  const deleteBtn = document.getElementById("add-delete");
  const cancelBtn = document.getElementById("add-cancel");

  // "Vill läsa" ikryssad: datum och betyg behövs inte
  function showWantFields() {
    const want = field("want").checked;
    document.getElementById("add-read").hidden = want;
    document.getElementById("add-rating").hidden = want;
    field("read").required = !want;
  }
  field("want").addEventListener("change", showWantFields);

  // book: boken som ska ändras, eller null för en ny. finished: öppnad via "Jag har läst den".
  function openForm(book, finished = false) {
    form.reset();
    editing = book;
    // En ny bok behåller sitt id tills den är sparad, så att ett nytt försök inte ger dubbletter
    bookId = book ? book.id : `egen-${Date.now()}`;
    // Ett bytt omslag får ett nytt filnamn, annars kan webbläsaren fortsätta visa det gamla
    coverPath = `bocker/omslag/${bookId}${book ? `-${Date.now()}` : ""}.jpg`;
    setCover(null);
    coverJob = Promise.resolve();
    field("read").max = today();
    field("read").value = book?.read ?? today();
    field("want").checked = book ? Boolean(book.want) : Boolean(window.wantPage);
    if (book) {
      field("title").value = book.fullTitle;
      field("author").value = book.author;
      field("rating").value = book.rating ?? "";
      field("published").value = book.published ?? "";
      field("pages").value = book.pages ?? "";
      if (book.cover) { preview.src = book.cover; preview.hidden = false; }
    }
    before = readFields();
    if (finished) field("want").checked = false;
    showWantFields();
    document.getElementById("add-heading").textContent = finished ? "Jag har läst den" : book ? "Ändra bok" : "Lägg till ny bok";
    document.getElementById("add-cover-label").textContent = book?.cover ? "Byt omslag (valfritt)" : "Omslag (valfritt)";
    saveBtn.textContent = book ? "Spara ändringar" : "Spara bok";
    deleteBtn.hidden = !book;
    askDelete(false);
    message.textContent = "";
    status.textContent = "";
    showKeyBox();
    dialog.showModal();
    if (!book) field("title").focus();
  }
  document.getElementById("add").addEventListener("click", () => openForm(null));
  document.getElementById("shelf").addEventListener("click", (e) => {
    const btn = e.target.closest(".edit, .done");
    const book = btn && books.find((b) => b.id === btn.dataset.id); // "books" finns i shelf.js
    if (book) openForm(book, btn.classList.contains("done"));
  });
  cancelBtn.addEventListener("click", () => dialog.close());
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

  // Det som går att fylla i, med samma namn som i books.json
  function readFields() {
    const fullTitle = field("title").value.trim();
    const want = field("want").checked;
    const read = want ? null : field("read").value;
    return {
      title: fullTitle.split(/:\s/)[0], // kort titel, utan undertitel
      fullTitle,
      author: field("author").value.trim(),
      published: Number(field("published").value) || null,
      pages: Number(field("pages").value) || null,
      rating: want ? null : Number(field("rating").value) || null,
      read,
      year: read ? Number(read.slice(0, 4)) : null,
      want: want ? editing?.want ?? today() : undefined, // undefined skrivs inte till filen
    };
  }

  // En helt ny bok, med alla fält i samma ordning som de andra i books.json
  function newBook(image) {
    const { title, fullTitle, author, published, pages, rating, read, year, want } = readFields();
    return {
      id: bookId, title, fullTitle, series: null, author, published, pages, rating, read, year,
      isbn: null, cover: null, avg: null, genres: [], want, ...coverFields(image),
    };
  }
  const coverFields = (image) => (image ? { cover: `/${coverPath}`, colors: image.colors } : {});

  // Bara det du har ändrat, så att inget annat skrivs över om sidan visar en äldre version
  function changedFields(image) {
    const changes = Object.entries(readFields()).filter(([name, value]) => value !== before[name]);
    return { ...Object.fromEntries(changes), ...coverFields(image) };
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

  // Filens version hos GitHub (sha), eller undefined om filen inte finns
  async function shaOf(path, key) {
    try {
      return (await github(key, path)).sha;
    } catch (err) {
      if (err.status === 404) return undefined;
      throw err;
    }
  }

  // Sparar omslaget som en egen fil. Finns den redan (från ett avbrutet försök) skrivs den över.
  async function saveCover(image, title, key) {
    const sha = await shaOf(coverPath, key);
    await github(key, coverPath, {
      method: "PUT",
      body: JSON.stringify({ message: `Omslag: ${title}`, content: image.dataUrl.split(",")[1], sha, branch: "main" }),
    });
  }

  // Städar bort ett omslag som inte används längre. Bara egna bilder, inte de från Goodreads.
  // Misslyckas det gör det inget: boken är redan sparad och bilden ligger bara kvar oanvänd.
  async function removeCover(cover, key) {
    if (!cover?.startsWith("/bocker/omslag/")) return;
    const path = cover.slice(1);
    try {
      const sha = await shaOf(path, key);
      if (!sha) return;
      await github(key, path, {
        method: "DELETE",
        body: JSON.stringify({ message: "Tar bort oanvänt omslag", sha, branch: "main" }),
      });
    } catch {}
  }

  // Hämtar den senaste listan, låter update() ändra den och sparar. Returnerar den nya listan.
  // Ger update() tillbaka samma lista finns inget att spara.
  async function save(key, text, update, image = null, retry = true) {
    const file = await github(key, BOOKS);
    const list = JSON.parse(decode(file.content));
    const updated = update(list);
    if (updated === list) return list;
    const next = [...updated].sort((a, b) =>
      // Lästa först, senaste överst. Sedan de du vill läsa, senast tillagda överst.
      (b.read ?? "").localeCompare(a.read ?? "") || (b.want ?? "").localeCompare(a.want ?? ""));
    // En bok per rad, precis som scripts/books.js skriver filen
    const json = "[\n" + next.map((b) => JSON.stringify(b)).join(",\n") + "\n]\n";
    try {
      if (image) await saveCover(image, text, key); // omslaget först, så att boken aldrig pekar på en bild som saknas
      await github(key, BOOKS, {
        method: "PUT",
        body: JSON.stringify({ message: text, content: encode(json), sha: file.sha, branch: "main" }),
      });
    } catch (err) {
      // 409: någon annan ändring hann före. Hämta om och försök en gång till.
      if (err.status === 409 && retry) return save(key, text, update, image, false);
      throw err;
    }
    return next;
  }

  // Kör en sparning: låser knapparna, visar fel och uppdaterar sidan när det är klart.
  // work(key) returnerar { list, year, done } eller null om inget sparades.
  async function run(progress, work) {
    if (saveBtn.disabled) return;
    const key = getKey() || field("key").value.trim();
    saveBtn.disabled = cancelBtn.disabled = deleteBtn.disabled = true;
    message.textContent = progress;
    try {
      const result = await work(key);
      if (!result) return;
      setKey(key); // spara nyckeln först när den har fungerat
      dialog.close();
      if (!window.wantPage) {
        // Visa bokens år. Finns inga böcker kvar det året visas det senaste.
        const year = result.year ?? window.shownYear;
        const hash = result.list.some((b) => b.year === year) ? `#${year}` : "";
        history.replaceState(null, "", location.pathname + location.search + hash);
      }
      rememberList(result.list); // finns i shelf.js, liksom setBooks och newCovers
      setBooks(result.list);
      status.textContent = `${result.done} Det kan ta någon minut innan det syns på andra enheter.`;
    } catch (err) {
      if (err.status === 401) { setKey(null); showKeyBox(); }
      message.textContent = err.message;
    } finally {
      saveBtn.disabled = cancelBtn.disabled = deleteBtn.disabled = false;
    }
  }

  // Ta bort kräver två klick. Första klicket frågar, andra tar bort.
  let deleteAsked = false;
  function askDelete(ask) {
    deleteAsked = ask;
    deleteBtn.textContent = ask ? "Ja, ta bort boken" : "Ta bort boken";
  }
  form.addEventListener("input", () => askDelete(false));
  deleteBtn.addEventListener("click", () => {
    if (!getKey() && !field("key").reportValidity()) return;
    if (!deleteAsked) {
      askDelete(true);
      message.textContent = `Vill du ta bort ”${editing.title}”? Klicka en gång till.`;
      return;
    }
    askDelete(false);
    const book = editing;
    run("Tar bort…", async (key) => {
      let removed = null;
      const list = await save(key, `Tar bort bok: ${book.title}`, (all) => {
        removed = all.find((b) => b.id === book.id);
        return removed ? all.filter((b) => b.id !== book.id) : all; // redan borttagen: inget att göra
      });
      newCovers.delete(book.id);
      await removeCover(removed?.cover, key);
      return { list, year: book.year, done: `”${book.title}” är borttagen.` };
    });
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    askDelete(false);
    if (!field("title").value.trim() || !field("author").value.trim()) {
      message.textContent = "Fyll i både titel och författare.";
      return;
    }
    const progress = "Sparar…";
    run(progress, async (key) => {
      await coverJob;
      if (message.textContent !== progress) return null; // bilden gick inte att läsa
      const image = cover;
      const { title, year, want } = readFields();
      let list;
      let oldCover = null;
      if (editing) {
        const changes = changedFields(image);
        if (Object.keys(changes).length === 0) {
          message.textContent = "Du har inte ändrat något.";
          return null;
        }
        list = await save(key, `Ändrar bok: ${title}`, (all) => {
          const old = all.find((b) => b.id === bookId);
          if (!old) throw new Error("Boken finns inte längre i listan. Ladda om sidan.");
          oldCover = old.cover;
          return all.map((b) => (b === old ? { ...b, ...changes } : b));
        }, image);
      } else {
        const book = newBook(image);
        // Finns id:t redan sparades boken vid förra försöket
        list = await save(key, `Ny bok: ${title}`, (all) => (all.some((b) => b.id === book.id) ? all : [book, ...all]), image);
      }
      if (image) {
        newCovers.set(bookId, image.dataUrl);
        if (oldCover !== `/${coverPath}`) await removeCover(oldCover, key);
      }
      // Säg vart boken tog vägen om den inte hamnade på sidan du står på
      const elsewhere = Boolean(want) !== Boolean(window.wantPage);
      const done = elsewhere ? `”${title}” finns nu under ${want ? "Vill läsa" : "Lästa"}.`
        : editing ? `Ändringarna i ”${title}” är sparade.`
        : `”${title}” är sparad.`;
      return { list, year, done };
    });
  });
})();
