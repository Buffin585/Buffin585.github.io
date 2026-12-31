// Nyhetsblocken på startsidan. Rubrikerna kommer från news.json,
// som scripts/news.js uppdaterar en gång i timmen.
(function () {
  const BOXES = { sweden: "news-sweden", world: "news-world" };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // "13:47" i dag, "i går 19:59", annars "29 dec."
  function when(iso) {
    const time = new Date(iso);
    const clock = time.toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" });
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (time.toDateString() === new Date().toDateString()) return clock;
    if (time.toDateString() === yesterday.toDateString()) return `i går ${clock}`;
    return time.toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
  }

  const failed = '<p class="failed">Nyheterna kunde inte hämtas just nu.</p>';
  function show(id, list) {
    document.getElementById(id).innerHTML = !list?.length ? failed : `<ul class="news">${list.map((n) => `
      <li><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a>
        <time datetime="${esc(n.time)}">${when(n.time)}</time></li>`).join("")}
    </ul>`;
  }

  fetch("/news.json", { cache: "no-cache" }) // fråga alltid om det finns en nyare version
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .catch(() => ({}))
    .then((news) => { for (const [name, id] of Object.entries(BOXES)) show(id, news[name]); });
})();
