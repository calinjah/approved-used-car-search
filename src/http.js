// The one network helper. Any non-200 response throws.

export async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status !== 200) throw new Error(`POST ${url} returned HTTP ${response.status}`);
  return response.json();
}

/** A GitHub REST call with the job's token. Any non-2xx response throws. Returns parsed JSON. */
export async function githubJson(method, url, token, body) {
  const response = await fetch(url, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status < 200 || response.status > 299) {
    throw new Error(`${method} ${url} returned HTTP ${response.status}: ${await response.text()}`);
  }
  return response.json();
}
