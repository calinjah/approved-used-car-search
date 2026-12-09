// Wires the picker page to the DOM. All logic lives in the other modules.

import { FUEL_TYPES, TRANSMISSIONS } from "./criteria.js";
import { postJson } from "./http.js";
import { escapeHtml, readForm, renderModelBoxes, renderResults } from "./page.js";
import { SUPPORTED_BRANDS, fetchModelOptions, search } from "./search.js";

const $ = (selector) => document.querySelector(selector);
const modelOptions = {}; // brand -> model name -> code, filled as brands are ticked

const chips = (name, values) =>
  values
    .map((v) => `<label class="chip"><input type="checkbox" name="${name}" value="${escapeHtml(v)}"><span>${escapeHtml(v)}</span></label>`)
    .join("");

$("#brands").innerHTML = chips("brand", SUPPORTED_BRANDS);
$("#fuels").innerHTML = chips("fuel", FUEL_TYPES);
$("#gearboxes").innerHTML = chips("transmission", TRANSMISSIONS);
$("#models").innerHTML = SUPPORTED_BRANDS.map(
  (b) => `<fieldset class="models" id="models-${b}" hidden><legend>${escapeHtml(b)} models <small>none ticked = any</small></legend><div class="grid"></div></fieldset>`,
).join("");

async function showModels(brand) {
  const box = $(`#models-${brand} .grid`);
  if (brand in modelOptions) return;
  box.innerHTML = `<p class="note">Loading ${escapeHtml(brand)} models in stock…</p>`;
  try {
    modelOptions[brand] = await fetchModelOptions(postJson, brand);
    box.innerHTML = renderModelBoxes(brand, Object.keys(modelOptions[brand]));
  } catch (e) {
    box.innerHTML = `<p class="error">Could not load ${escapeHtml(brand)} models: ${escapeHtml(e.message)}</p>`;
  }
}

$("#brands").addEventListener("change", (event) => {
  const brand = event.target.value;
  const section = $(`#models-${brand}`);
  section.hidden = !event.target.checked;
  if (event.target.checked) showModels(brand);
});

function formValues(form) {
  const data = new FormData(form);
  const checkedModels = data.getAll("model").filter((v) => data.getAll("brand").includes(v.split(":")[0]));
  return {
    brand: data.getAll("brand"),
    model: checkedModels,
    maxPrice: data.get("maxPrice"),
    maxMileage: data.get("maxMileage"),
    minYear: data.get("minYear"),
    fuel: data.getAll("fuel"),
    transmission: data.getAll("transmission"),
  };
}

$("#search").addEventListener("submit", async (event) => {
  event.preventDefault();
  const out = $("#results");
  const button = $("#go");
  let criteria;
  try {
    criteria = readForm(formValues(event.target));
  } catch (e) {
    out.innerHTML = `<p class="error">${escapeHtml(e.message)}</p>`;
    return;
  }
  button.disabled = true;
  out.innerHTML = `<p class="note">Searching approved stock…</p>`;
  try {
    const listings = await search(postJson, criteria, modelOptions);
    out.innerHTML = `<h2>Top ${listings.length || ""} approved listings</h2>${renderResults(listings)}`;
  } catch (e) {
    out.innerHTML = `<p class="error">Search failed: ${escapeHtml(e.message)}</p>`;
  } finally {
    button.disabled = false;
  }
});
