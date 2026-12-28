/** Downloads a bounded HTTPS source from an explicit host allowlist without redirects. */
export async function fetchSource({
  url,
  allowedHosts,
  maxBytes = 2_000_000,
}: {
  url: string;
  allowedHosts: string[];
  maxBytes?: number;
}) {
  const destination = new URL(url);
  const hasForbiddenDestination =
    destination.protocol !== "https:" ||
    !allowedHosts.includes(destination.hostname) ||
    Boolean(destination.username) ||
    Boolean(destination.password);
  if (hasForbiddenDestination) throw Error("destination_not_allowed");
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { "User-Agent": "Prisme/1.0 (document collection)" },
  });
  if (!response.ok) throw Error(`source_http_${response.status}`);
  if (Number(response.headers.get("content-length")) > maxBytes)
    throw Error("source_too_large");
  if (!response.body) throw Error("source_body_missing");
  const reader = response.body.getReader();
  let size = 0;
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw Error("source_too_large");
    }
    chunks.push(value);
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}
