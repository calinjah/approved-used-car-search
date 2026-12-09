// Pure helpers for the picker page: form values to criteria, and listings to HTML.

import { makeCriteria, parseOptionalInt } from "./criteria.js";

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** Groups "Brand:Model" values by brand. Every chosen brand gets an entry; no models = any. */
export function parseModels(brands, modelValues) {
  const models = Object.fromEntries(brands.map((b) => [b, []]));
  for (const value of modelValues) {
    const i = value.indexOf(":");
    const brand = value.slice(0, i);
    const model = value.slice(i + 1);
    if (i < 1 || model === "") throw new Error(`Model must look like Brand:Model, got "${value}".`);
    if (!(brand in models)) throw new Error(`Model "${value}" names brand ${brand}, which was not chosen.`);
    models[brand].push(model);
  }
  return models;
}

/** `values` holds the form's fields: arrays for checkbox groups, strings for number boxes. */
export function readForm(values) {
  return makeCriteria({
    models: parseModels(values.brand, values.model),
    maxPrice: parseOptionalInt("Max price", values.maxPrice),
    maxMileage: parseOptionalInt("Max mileage", values.maxMileage),
    minYear: parseOptionalInt("Registered from", values.minYear),
    fuelTypes: values.fuel,
    transmissions: values.transmission,
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const gbp = (n) => `£${n.toLocaleString("en-GB")}`;

/** "2021-07-07" -> "Jul 2021", read as a calendar date (no time zone shift). */
export function monthYear(isoDate) {
  const [year, month] = isoDate.split("-");
  return `${MONTHS[Number(month) - 1]} ${year}`;
}

export function renderResults(listings) {
  if (listings.length === 0) return `<p class="empty">No approved listings match. Try widening a must-have.</p>`;
  const items = listings
    .map(
      (l, i) => `<li class="car">
  <span class="rank">${i + 1}</span>
  <div class="body">
    <a class="title" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">${escapeHtml(`${l.brand} ${l.model}`)}</a>
    <span class="version">${escapeHtml(l.version)}</span>
    <div class="facts">
      <span>${escapeHtml(Number(l.mileageMiles).toLocaleString("en-GB"))} miles</span>
      <span>${escapeHtml(monthYear(l.registrationDate))}</span>
      <span>${escapeHtml(l.fuelType)}</span>
      <span>${escapeHtml(l.transmission)}</span>
    </div>
    <div class="dealer">${escapeHtml(`${l.dealerName}, ${l.dealerTown} ${l.dealerPostcode}`)} · from <a href="${escapeHtml(l.sourceSite)}" target="_blank" rel="noopener">${escapeHtml(new URL(l.sourceSite).host)}</a></div>
  </div>
  <span class="price">${escapeHtml(gbp(l.priceGbp))}</span>
</li>`,
    )
    .join("");
  return `<ol class="cars">${items}</ol>`;
}

export function renderModelBoxes(brand, modelNames) {
  return [...modelNames]
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }))
    .map(
      (m) =>
        `<label class="chip"><input type="checkbox" name="model" value="${escapeHtml(`${brand}:${m}`)}"><span>${escapeHtml(m)}</span></label>`,
    )
    .join("");
}
