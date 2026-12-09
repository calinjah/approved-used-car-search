// Daily job: rerun every open watch issue and comment with cars not reported before.
// Run by .github/workflows/watch.yml with GITHUB_TOKEN and GITHUB_REPOSITORY set.

import { githubJson, postJson } from "../src/http.js";
import { localIsoDate, readForm } from "../src/page.js";
import { fetchModelOptions, search } from "../src/search.js";
import { isWatchIssue, newListings, parseWatchBody, renderWatchComment, seenUrls } from "../src/watch.js";

const MAX_WATCHES = 30; // keeps the job's load on the brand API small if many watches are opened

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Environment variable ${name} is required.`);
  return value;
}

const token = env("GITHUB_TOKEN");
const api = `https://api.github.com/repos/${env("GITHUB_REPOSITORY")}`;
const gh = (method, path, body) => githubJson(method, `${api}${path}`, token, body);

async function allPages(path) {
  const items = [];
  for (let page = 1; ; page++) {
    const batch = await gh("GET", `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

const modelOptions = {};
async function modelOptionsFor(brands) {
  for (const brand of brands) if (!(brand in modelOptions)) modelOptions[brand] = await fetchModelOptions(postJson, brand);
  return modelOptions;
}

async function checkWatch(issue, today) {
  let values;
  try {
    values = parseWatchBody(issue.body);
  } catch (e) {
    await gh("POST", `/issues/${issue.number}/comments`, { body: `This watch can't be run: ${e.message} Please open a new one from the search page.` });
    await gh("PATCH", `/issues/${issue.number}`, { state: "closed", state_reason: "not_planned" });
    console.log(`#${issue.number}: invalid watch, closed (${e.message})`);
    return;
  }
  const criteria = readForm(values);
  const brandsWithModels = Object.entries(criteria.models).filter(([, models]) => models.length).map(([brand]) => brand);
  const top = await search(postJson, criteria, await modelOptionsFor(brandsWithModels), today);
  const comments = await allPages(`/issues/${issue.number}/comments`);
  const fresh = newListings(top, seenUrls(comments.map((c) => c.body ?? "")));
  if (fresh.length) await gh("POST", `/issues/${issue.number}/comments`, { body: renderWatchComment(fresh, top) });
  console.log(`#${issue.number}: ${top.length} in top 10, ${fresh.length} new`);
}

const today = localIsoDate(new Date());
const issues = (await allPages("/issues?state=open&sort=created&direction=asc"))
  .filter((i) => !i.pull_request && isWatchIssue(i.body))
  .slice(0, MAX_WATCHES);
console.log(`${issues.length} open watches, today ${today}`);
for (const issue of issues) await checkWatch(issue, today);
