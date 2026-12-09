// Toyota and Lexus UK approved-used stock.
//
// Both brands run on Toyota Europe's used-car platform. Listings and model options both come from
// the JSON API that the brands' own stock pages call. It allows calls from any website (CORS *).
// Every function that calls the API takes `post` (see http.js) so tests can pass a fake.

const API_RESULTS_URL = "https://usc-webcomponents.toyota-europe.com/v1/api/usedcars/results/gb/en?brand=";
export const PAGE_SIZE = 50;

const FUEL_CODES = { Petrol: "1", Diesel: "2", Hybrid: "5", "Plug-In Hybrid": "6", "All-Electric": "3" };
const TRANSMISSION_CODES = { Automatic: "AT", Manual: "MT" };

export const TOYOTA = {
  brand: "Toyota",
  apiBrand: "toyota",
  distributorCode: "94081",
  brandId: "38",
  approvedProgrammeCode: "4", // "Toyota Approved Used"
  stockPageUrl: "https://www.toyota.co.uk/used-vehicles-in-stock",
};
export const LEXUS = {
  brand: "Lexus",
  apiBrand: "lexus",
  distributorCode: "9408L",
  brandId: "22",
  approvedProgrammeCode: "2", // "Lexus SELECT"
  stockPageUrl: "https://www.lexus.co.uk/used-vehicles-in-stock",
};
export const SITES = { Toyota: TOYOTA, Lexus: LEXUS };

function requestBody(site, filters, offset, resultCount) {
  return {
    uscEnv: "production",
    filters,
    filterContext: "used",
    offset,
    resultCount,
    sortOrder: "cashAsc",
    distributorCode: site.distributorCode,
  };
}

const brandFilter = (site) => ({ filterId: "usedCarBrand", valueIds: [site.brandId] });
const callApi = (post, site, body) => post(API_RESULTS_URL + site.apiBrand, body);

/** Name of model `code`, or null when the site has no car of its own brand with that code. */
async function modelName(post, site, code) {
  const filters = [brandFilter(site), { filterId: "usedCarModel", valueIds: [code] }];
  const { results } = await callApi(post, site, requestBody(site, filters, 0, 1));
  return results.length ? results[0].product.model.description : null;
}

/**
 * Map of model name to API model code, for the site's own brand's models in stock.
 * The API's model aggregation lists codes for every make in stock, with no names, so each code
 * is named by looking up one of its cars; codes of other makes find no car of this brand.
 */
export async function fetchModelOptions(post, site) {
  const page = await callApi(post, site, requestBody(site, [brandFilter(site)], 0, 0));
  const codes = page.aggregations.usedCarModel.map((a) => a.valueId);
  const names = await Promise.all(codes.map((code) => modelName(post, site, code)));
  const options = {};
  codes.forEach((code, i) => {
    if (names[i] !== null) options[names[i]] = code;
  });
  return options;
}

export function buildRequest(site, criteria, modelCodes, offset) {
  const filters = [brandFilter(site)];
  if (modelCodes.length) filters.push({ filterId: "usedCarModel", valueIds: modelCodes });
  if (criteria.maxPrice !== null) filters.push({ filterId: "cash", min: null, max: criteria.maxPrice });
  if (criteria.maxMileage !== null) filters.push({ filterId: "usedCarMileage", min: null, max: criteria.maxMileage });
  if (criteria.minYear !== null) filters.push({ filterId: "usedCarYear", min: criteria.minYear, max: null });
  if (criteria.fuelTypes.length) {
    filters.push({ filterId: "usedCarFuelType", valueIds: criteria.fuelTypes.map((f) => FUEL_CODES[f]) });
  }
  if (criteria.transmissions.length) {
    filters.push({ filterId: "usedCarTransmission", valueIds: criteria.transmissions.map((t) => TRANSMISSION_CODES[t]) });
  }
  return requestBody(site, filters, offset, PAGE_SIZE);
}

function slugPart(value) {
  return value
    .normalize("NFD")
    .replaceAll("N/A", "")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[()]/g, "")
    .replace(/[\s,/]+/g, "-")
    .replaceAll("+", "plus")
    .replaceAll(".", "");
}

/** The listing's page on the brand site, built the way the site's own app builds it. */
export function listingUrl(site, result) {
  const p = result.product;
  const parts = [
    p.brand.description,
    p.model.description,
    result.history.registrationDate.slice(0, 4),
    p.bodyType,
    p.transmission.transmissionType.description,
    p.engine.marketingFuelType.description,
    result.id,
  ];
  const slug = parts.filter(Boolean).map(slugPart).join("-").replace(/-+/g, "-").toLowerCase();
  return `${site.stockPageUrl}/pdp.${slug}`;
}

export const isApproved = (site, result) => result.ucProgram.code === site.approvedProgrammeCode;

export function parseListing(site, result) {
  const p = result.product;
  const unit = result.mileage.unit.description;
  if (unit !== "mi") throw new Error(`Listing ${result.id} has mileage in "${unit}", expected miles.`);
  return {
    brand: p.brand.description,
    model: p.model.description,
    version: p.versionName,
    priceGbp: result.price.sellingPriceInclVAT,
    mileageMiles: result.mileage.value,
    registrationDate: result.history.registrationDate, // "YYYY-MM-DD"
    fuelType: p.engine.marketingFuelType.description,
    transmission: p.transmission.transmissionType.description,
    dealerName: result.dealer.name,
    dealerTown: result.dealer.address.city,
    dealerPostcode: result.dealer.address.zip,
    url: listingUrl(site, result),
    sourceSite: site.stockPageUrl,
  };
}

/** Up to `limit` approved listings matching `criteria` and `modelCodes` (empty = any), cheapest first. */
export async function search(post, site, criteria, modelCodes, limit) {
  const listings = [];
  let offset = 0;
  while (listings.length < limit) {
    const response = await callApi(post, site, buildRequest(site, criteria, modelCodes, offset));
    const page = response.results;
    for (const r of page) if (isApproved(site, r)) listings.push(parseListing(site, r));
    offset += page.length;
    if (page.length === 0 || offset >= response.totalResultCount) break;
  }
  return listings.slice(0, limit);
}
