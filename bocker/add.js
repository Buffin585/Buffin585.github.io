// "Lägg till ny bok" för Mina böcker: visar formuläret och sparar boken i books.json på GitHub.
//
// Du behöver en egen GitHub-nyckel (fine-grained token) som bara får ändra innehållet i det här repot.
// Nyckeln klistras in på sidan och sparas i webbläsaren, aldrig i koden.
(function () {
  const API = "https://api.github.com/repos/Buffin585/Buffin585.github.io/contents/bocker/books.json";
  const KEY = "bocker-github-nyckel";

  const dialog = document.getElementById("add-dialog");
  const form = document.getElementById("add-form");
  const keyBox = document.getElementById("add-key");
  const message = document.getElementById("add-message");
  const saveBtn = document.getElementById("add-save");
  const status = document.getElementById("add-status");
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
  document.getElementById("add").addEventListener("click", () => {
    form.reset();
    // Samma id tills boken är sparad, så att ett nytt försök inte ger dubbletter
    bookId = `egen-${Date.now()}`;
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
      cover: null,
      avg: null,
      genres: [],
    };
  }

  // GitHub skickar filer som base64. De här två klarar även å, ä och ö.
  const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  const encode = (text) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(""));

  async function github(key, options = {}) {
    let res;
    try {
      res = await fetch(API, {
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

  // Hämtar den senaste listan, lägger till boken och sparar. Returnerar den nya listan.
  async function save(book, key, retry = true) {
    const file = await github(key);
    const list = JSON.parse(decode(file.content));
    if (list.some((b) => b.id === book.id)) return list; // sparades redan vid förra försöket
    const next = [book, ...list].sort((a, b) => b.read.localeCompare(a.read));
    // En bok per rad, precis som scripts/books.js skriver filen
    const text = "[\n" + next.map((b) => JSON.stringify(b)).join(",\n") + "\n]\n";
    try {
      await github(key, {
        method: "PUT",
        body: JSON.stringify({ message: `Ny bok: ${book.title}`, content: encode(text), sha: file.sha, branch: "main" }),
      });
    } catch (err) {
      // 409: någon annan ändring hann före. Hämta om och försök en gång till.
      if (err.status === 409 && retry) return save(book, key, false);
      throw err;
    }
    return next;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (saveBtn.disabled) return;
    const book = readForm();
    if (!book.title || !book.author) {
      message.textContent = "Fyll i både titel och författare.";
      return;
    }
    const key = getKey() || field("key").value.trim();
    const cancelBtn = document.getElementById("add-cancel");
    saveBtn.disabled = cancelBtn.disabled = true;
    message.textContent = "Sparar…";
    try {
      books = await save(book, key); // "books" och "show" finns i index.html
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
