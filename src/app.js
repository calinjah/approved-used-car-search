// Wires the picker page to the DOM. All logic lives in the other modules.

import { FUEL_TYPES, TRANSMISSIONS } from "./criteria.js";
import { postJson } from "./http.js";
import { escapeHtml, localIsoDate, readForm, renderModelGroup, renderOptions, renderResults, summaryLabel } from "./page.js";
import { SUPPORTED_BRANDS, fetchModelOptions, search } from "./search.js";
import { watchIssueUrl } from "./watch.js";

const REPO = "calinjah/approved-used-car-search";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const modelOptions = {}; // brand -> model name -> code, filled as brands are ticked

const chips = (name, values) =>
  values
    .map((v) => `<label class="chip"><input type="checkbox" name="${name}" value="${escapeHtml(v)}"><span>${escapeHtml(v)}</span></label>`)
    .join("");

$("#brands").innerHTML = renderOptions("brand", SUPPORTED_BRANDS);
$("#model-groups").innerHTML = SUPPORTED_BRANDS.map(
  (b) => `<div class="group" id="models-${b}" hidden></div>`,
).join("");
$("#fuels").innerHTML = chips("fuel", FUEL_TYPES);
$("#gearboxes").innerHTML = chips("transmission", TRANSMISSIONS);

const chosenBrands = () => $$('input[name="brand"]:checked').map((i) => i.value);
const chosenModels = () =>
  $$('input[name="model"]:checked').map((i) => i.value).filter((v) => chosenBrands().includes(v.split(":")[0]));

function refreshSummaries() {
  const brands = chosenBrands();
  $("#brand-summary").textContent = summaryLabel(brands, "Choose brands");
  $("#model-summary").textContent = brands.length ? summaryLabel(chosenModels(), "Any model") : "Choose a brand first";
  $("#model-dd .dd-button").disabled = brands.length === 0;
}

// Drop-downs: the button toggles its panel; a click outside or Escape closes it.
function close(dd) {
  $(".dd-panel", dd).hidden = true;
  $(".dd-button", dd).setAttribute("aria-expanded", "false");
}
for (const dd of $$(".dropdown")) {
  $(".dd-button", dd).addEventListener("click", () => {
    const opening = $(".dd-panel", dd).hidden;
    $$(".dropdown").forEach(close);
    if (!opening) return;
    $(".dd-panel", dd).hidden = false;
    $(".dd-button", dd).setAttribute("aria-expanded", "true");
    ($(".dd-filter", dd) || $("input", $(".dd-panel", dd)))?.focus();
  });
  dd.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    close(dd);
    $(".dd-button", dd).focus();
  });
}
document.addEventListener("click", (event) => {
  for (const dd of $$(".dropdown")) if (!dd.contains(event.target)) close(dd);
});

$("#model-filter").addEventListener("input", (event) => {
  const text = event.target.value.trim().toLowerCase();
  for (const option of $$("#model-groups .option")) option.hidden = !option.dataset.label.includes(text);
});

async function showModels(brand) {
  const group = $(`#models-${brand}`);
  if (brand in modelOptions) return;
  group.innerHTML = `<div class="group-name">${escapeHtml(brand)}</div><p class="note">Loading models in stock…</p>`;
  try {
    modelOptions[brand] = await fetchModelOptions(postJson, brand);
    group.innerHTML = renderModelGroup(brand, Object.keys(modelOptions[brand]));
  } catch (e) {
    group.innerHTML = `<div class="group-name">${escapeHtml(brand)}</div><p class="error">Could not load models: ${escapeHtml(e.message)}</p>`;
  }
}

$("#brands").addEventListener("change", (event) => {
  const brand = event.target.value;
  $(`#models-${brand}`).hidden = !event.target.checked;
  if (event.target.checked) showModels(brand);
  refreshSummaries();
});
$("#model-groups").addEventListener("change", refreshSummaries);
refreshSummaries();

function formValues(form) {
  const data = new FormData(form);
  return {
    brand: chosenBrands(),
    model: chosenModels(),
    maxPrice: data.get("maxPrice"),
    maxMileage: data.get("maxMileage"),
    minYear: data.get("minYear"),
    fuel: data.getAll("fuel"),
    transmission: data.getAll("transmission"),
  };
}

$("#search").addEventListener("submit", async (event) => {
  event.preventDefault();
  $$(".dropdown").forEach(close);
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
    const listings = await search(postJson, criteria, modelOptions, localIsoDate(new Date()));
    out.innerHTML = `<h2>Top ${listings.length || ""} best buys</h2>${renderResults(listings)}`;
  } catch (e) {
    out.innerHTML = `<p class="error">Search failed: ${escapeHtml(e.message)}</p>`;
  } finally {
    button.disabled = false;
  }
});

$("#watch").addEventListener("click", () => {
  const values = formValues($("#search"));
  let url;
  try {
    url = watchIssueUrl(REPO, values);
  } catch (e) {
    $("#results").innerHTML = `<p class="error">${escapeHtml(e.message)}</p>`;
    return;
  }
  window.open(url, "_blank", "noopener");
});
