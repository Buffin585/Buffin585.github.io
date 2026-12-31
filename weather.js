// Väderblocket på startsidan: vädret just nu och tre dagar framåt.
// Hämtas direkt från Open-Meteo när sidan öppnas. Tjänsten är gratis och kräver ingen nyckel.
(function () {
  const PLACE = { name: "Stockholm", latitude: 59.33, longitude: 18.07 };
  const URL = "https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({
    latitude: PLACE.latitude,
    longitude: PLACE.longitude,
    current: "temperature_2m,weather_code,wind_speed_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
    forecast_days: 3,
    timezone: "Europe/Stockholm",
    wind_speed_unit: "ms",
  });

  // Vädret kommer som en kod (WMO). Första raden där koden är högst "upTo" gäller.
  const KINDS = [
    { upTo: 0, icon: "☀️", text: "Klart" },
    { upTo: 1, icon: "🌤️", text: "Mest klart" },
    { upTo: 2, icon: "⛅", text: "Halvklart" },
    { upTo: 3, icon: "☁️", text: "Mulet" },
    { upTo: 48, icon: "🌫️", text: "Dimma" },
    { upTo: 57, icon: "🌦️", text: "Duggregn" },
    { upTo: 67, icon: "🌧️", text: "Regn" },
    { upTo: 77, icon: "🌨️", text: "Snö" },
    { upTo: 82, icon: "🌧️", text: "Regnskurar" },
    { upTo: 86, icon: "🌨️", text: "Snöbyar" },
    { upTo: 99, icon: "⛈️", text: "Åska" },
  ];
  const kind = (code) => KINDS.find((k) => code <= k.upTo) ?? { icon: "", text: "" };

  const number = (n, decimals = 0) => n.toLocaleString("sv-SE", { maximumFractionDigits: decimals });
  const degrees = (n) => `${number(Math.round(n) || 0)}°`; // "|| 0" så att -0,3 inte blir "−0°"
  const dayName = (date, i) => {
    if (i < 2) return ["I dag", "I morgon"][i];
    const name = new Date(`${date}T12:00`).toLocaleDateString("sv-SE", { weekday: "long" });
    return name[0].toUpperCase() + name.slice(1);
  };

  const box = document.getElementById("weather");

  function show({ current, daily }) {
    const now = kind(current.weather_code);
    // Ingen sol på natten
    const icon = !current.is_day && current.weather_code <= 1 ? "🌙" : now.icon;
    box.innerHTML = `
      <div class="now">
        <span class="now-icon" aria-hidden="true">${icon}</span>
        <span class="now-temp">${degrees(current.temperature_2m)}</span>
        <span class="now-text">${now.text}<span class="desc">Vind ${number(current.wind_speed_10m)} m/s</span></span>
      </div>
      <ul class="days">${daily.time.map((date, i) => {
        const day = kind(daily.weather_code[i]);
        const rain = daily.precipitation_sum[i];
        return `
        <li>
          <span class="day">${dayName(date, i)}</span>
          <span class="day-text"><span aria-hidden="true">${day.icon}</span> ${day.text}</span>
          <span class="day-rain">${rain >= 0.1 ? `${number(rain, 1)} mm` : ""}</span>
          <span class="day-temp">${degrees(daily.temperature_2m_max[i])} <span class="low">${degrees(daily.temperature_2m_min[i])}</span></span>
        </li>`;
      }).join("")}
      </ul>`;
  }

  fetch(URL, { signal: AbortSignal.timeout(10000) })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then(show)
    .catch(() => { box.innerHTML = '<p class="failed">Vädret kunde inte hämtas just nu.</p>'; });
})();
