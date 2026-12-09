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
