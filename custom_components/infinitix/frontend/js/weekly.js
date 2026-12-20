// Weekly weather forecast: opened by tapping the weather chip on the dashboard.
// Data is Home Assistant's own forecast of the chosen weather entity (weather/subscribe_forecast); nothing is fetched elsewhere.

import { esc, locale } from "./util.js";
import { icon, translateState } from "./cards.js";
import { subscribeForecast } from "./saver.js";

const ICON = {
  "clear-night": "mdi:weather-night", cloudy: "mdi:weather-cloudy", exceptional: "mdi:alert-circle-outline", fog: "mdi:weather-fog", hail: "mdi:weather-hail",
  lightning: "mdi:weather-lightning", "lightning-rainy": "mdi:weather-lightning-rainy", partlycloudy: "mdi:weather-partly-cloudy", pouring: "mdi:weather-pouring",
  rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy", "snowy-rainy": "mdi:weather-snowy-rainy", sunny: "mdi:weather-sunny", windy: "mdi:weather-windy",
  "windy-variant": "mdi:weather-windy-variant",
};
const GLYPH = { sunny: "☀️", "clear-night": "🌙", partlycloudy: "⛅", cloudy: "☁️", rainy: "🌧️", pouring: "🌧️", snowy: "❄️", "snowy-rainy": "🌨️", fog: "🌫️", windy: "💨", "windy-variant": "💨", lightning: "⚡", "lightning-rainy": "⛈️", hail: "🌨️", exceptional: "⚠️" };
const wxIcon = (c) => ICON[c] || "mdi:weather-partly-cloudy";
/** The Home Assistant icon when its element exists (inside HA); an emoji otherwise, so the card never shows a bare dot. */
const wxGlyph = (c) => (typeof customElements !== "undefined" && customElements.get("ha-icon") ? icon(wxIcon(c), "sensor") : `<span class="ico" aria-hidden="true">${GLYPH[c] || "⛅"}</span>`);
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function weeklyHTML(app) {
  const { t } = app, fc = app._fc, st = fc && app._hass.states[fc.entity];
  if (!st) return `<p class="muted">${esc(t("forecast_none"))}</p>`;
  const unit = st.attributes.temperature_unit || "°", loc = locale(app.lang);
  const cond = (c) => translateState(t, c) ?? c ?? "";
  const stat = (key, label, val, suffix = "") => (val == null || val === "" ? "" : `<div class="wx-stat"><span class="muted small">${esc(label)}</span><b><bdi dir="ltr">${esc(val)}${esc(suffix)}</bdi></b></div>`);
  const now = `<div class="wx-now"><span class="wx-big-ic">${wxGlyph(st.state)}</span>
    <div class="wx-temp"><b dir="ltr">${st.attributes.temperature != null ? esc(Math.round(st.attributes.temperature)) : "–"}${esc(unit)}</b><span class="muted">${esc(cond(st.state))}</span></div>
    <div class="wx-stats">${stat("h", t("wx_humidity"), st.attributes.humidity, "%")}${stat("w", t("wx_wind"), st.attributes.wind_speed != null ? Math.round(st.attributes.wind_speed) : null, ` ${st.attributes.wind_speed_unit || ""}`)}${stat("p", t("wx_pressure"), st.attributes.pressure != null ? Math.round(st.attributes.pressure) : null, ` ${st.attributes.pressure_unit || ""}`)}</div></div>`;
  if (!fc.supported.daily) return `${now}<p class="muted">${esc(t("forecast_none"))}</p>`;
  if (!fc.daily) return `${now}<p class="muted">${esc(t("forecast_loading"))}</p>`;
  const days = fc.daily.slice(0, 7);
  if (!days.length) return `${now}<p class="muted">${esc(t("forecast_none"))}</p>`;
  const highs = days.map((d) => d.temperature).filter((v) => typeof v === "number"), lows = days.map((d) => d.templow).filter((v) => typeof v === "number");
  const lo = Math.min(...lows, ...highs), hi = Math.max(...highs, ...lows), span = Math.max(1, hi - lo);
  const today = new Date();
  const rows = days.map((d) => {
    const date = new Date(d.datetime), name = sameDay(date, today) ? t("wx_today") : new Intl.DateTimeFormat(loc, { weekday: "long" }).format(date);
    const sub = new Intl.DateTimeFormat(loc, { day: "numeric", month: "numeric" }).format(date);
    const a = typeof d.templow === "number" ? d.templow : d.temperature, b = typeof d.temperature === "number" ? d.temperature : a;
    const left = ((Math.min(a, b) - lo) / span) * 100, width = Math.max(6, ((Math.max(a, b) - Math.min(a, b)) / span) * 100);
    const rain = typeof d.precipitation_probability === "number" ? d.precipitation_probability : null;
    return `<li class="wx-day ${sameDay(date, today) ? "today" : ""}"><div class="wx-d"><b>${esc(name)}</b><span class="muted small">${esc(sub)}</span></div>
      <span class="wx-ic" title="${esc(cond(d.condition))}">${wxGlyph(d.condition)}</span>
      <span class="wx-rain small ${rain ? "" : "none"}" aria-label="${esc(t("wx_rain"))}">${rain != null ? `💧 <bdi dir="ltr">${esc(Math.round(rain))}%</bdi>` : ""}</span>
      <span class="wx-lo" dir="ltr">${typeof d.templow === "number" ? esc(Math.round(d.templow)) : ""}°</span>
      <span class="wx-bar" aria-hidden="true"><i style="inset-inline-start:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></i></span>
      <span class="wx-hi" dir="ltr">${typeof d.temperature === "number" ? esc(Math.round(d.temperature)) : ""}°</span></li>`;
  }).join("");
  return `${now}<ul class="wx-days" aria-label="${esc(t("wx_title"))}">${rows}</ul>`;
}

export function openWeekly(app) {
  const { t } = app;
  const unsub = subscribeForecast(app, () => { const n = app._overlay.querySelector("[data-wx-body]"); if (n) n.innerHTML = weeklyHTML(app); });
  app.openModal({
    title: t("wx_title"), wide: true, body: `<div class="wx" data-wx-body>${weeklyHTML(app)}</div>`,
    actions: [{ id: "close", label: t("close"), cls: "primary" }],
    onAction: () => { unsub(); return true; },
  });
}
