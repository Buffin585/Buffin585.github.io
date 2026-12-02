// Enkelt lösenordsskydd för duomilia.se – mest "for show".
// Sidan döljs tills rätt lösenord skrivs in. Webbläsaren kommer sedan ihåg det.
// OBS: det här är inget riktigt skydd. Allt innehåll finns ändå i koden och på GitHub.
//
// Lösenordet står inte i klartext här, bara som en SHA-256-"fingeravtryck".
// Byta lösenord: kör  node -e 'console.log(require("crypto").createHash("sha256").update("nyttord").digest("hex"))'
// och klistra in resultatet i HASH nedan (skriv ordet med små bokstäver).
(function () {
  var HASH = "27560a33075a3c2abeaba93e043e5cc628702a9723598d7c4016c762b82f7c92";
  var KEY = "duomilia-gate";

  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  if (saved === HASH) return; // redan inloggad på den här enheten

  // Dölj sidans innehåll direkt, innan något hinner synas
  document.documentElement.classList.add("locked");
  var style = document.createElement("style");
  style.textContent =
    "html.locked body > :not(#gate) { display: none !important; }" +
    "#gate { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 24px 16px;" +
    "  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #fff;" +
    "  background: #2a201c linear-gradient(rgba(0,0,0,.35), rgba(0,0,0,.6)), url('/images/bakgrund.jpg') center 30% / cover; }" +
    "#gate form { width: 100%; max-width: 320px; padding: 28px 24px; border-radius: 16px;" +
    "  background: rgba(20,16,14,.55); border: 1px solid rgba(255,255,255,.22); backdrop-filter: blur(6px); text-align: center; }" +
    "#gate h1 { margin: 0 0 4px; font-size: 1.8rem; letter-spacing: -0.02em; }" +
    "#gate p { margin: 0 0 18px; color: rgba(255,255,255,.78); font-size: .95rem; }" +
    "#gate input, #gate button { width: 100%; font: inherit; padding: 10px 12px; border-radius: 10px; }" +
    "#gate input { border: 1px solid rgba(255,255,255,.3); background: rgba(255,255,255,.12); color: #fff; margin-bottom: 10px; }" +
    "#gate input::placeholder { color: rgba(255,255,255,.6); }" +
    "#gate button { border: 0; background: #ffa25c; color: #2a201c; font-weight: 700; cursor: pointer; }" +
    "#gate .error { min-height: 1.4em; margin: 10px 0 0; color: #ffb39a; font-size: .9rem; }";
  document.head.appendChild(style);

  // Gör om text till SHA-256 (samma som HASH ovan)
  function sha256(text) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
      return Array.from(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var gate = document.createElement("div");
    gate.id = "gate";
    gate.innerHTML =
      '<form autocomplete="off">' +
      "<h1>Duomilia</h1>" +
      "<p>Skriv lösenordet för att komma in.</p>" +
      '<input type="password" aria-label="Lösenord" placeholder="Lösenord" autofocus>' +
      '<button type="submit">Gå in</button>' +
      '<p class="error" role="alert"></p>' +
      "</form>";
    document.body.prepend(gate);

    var form = gate.querySelector("form");
    var input = gate.querySelector("input");
    var error = gate.querySelector(".error");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      sha256(input.value.trim().toLowerCase()).then(function (hash) {
        if (hash === HASH) {
          try { localStorage.setItem(KEY, HASH); } catch (err) {}
          gate.remove();
          document.documentElement.classList.remove("locked");
        } else {
          error.textContent = "Fel lösenord, försök igen.";
          input.select();
        }
      });
    });
  });
})();
