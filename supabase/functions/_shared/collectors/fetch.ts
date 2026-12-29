type SourceInput = {
  url: string;
  allowedHosts: string[];
  maxBytes?: number;
  etag?: string | null;
  lastModified?: string | null;
  timeoutMs?: number;
};
/** Downloads a bounded HTTPS source with conditional requests and no redirects. */
export async function fetchSourceResponse({
  url,
  allowedHosts,
  maxBytes = 2_000_000,
  etag,
  lastModified,
  timeoutMs = 15000,
}: SourceInput) {
  const destination = new URL(url);
  const hasForbiddenDestination =
    destination.protocol !== "https:" ||
    !allowedHosts.includes(destination.hostname) ||
    Boolean(destination.port) ||
    Boolean(destination.username) ||
    Boolean(destination.password);
  if (hasForbiddenDestination) throw Error("destination_not_allowed");
  const headers = new Headers({
    "User-Agent": "Prisme/1.0 (document collection)",
  });
  if (etag) headers.set("If-None-Match", etag);
  if (lastModified) headers.set("If-Modified-Since", lastModified);
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
    headers,
  });
  const validators = {
    etag: response.headers.get("etag"),
    lastModified: response.headers.get("last-modified"),
  };
  if (response.status === 304) {
    if (!etag && !lastModified) throw Error("unexpected_not_modified");
    return { state: "not_modified", ...validators } as const;
  }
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
  return { state: "downloaded", bytes: result, ...validators } as const;
}
/** Downloads a bounded source without accepting an unrequested cache-only response. */
export async function fetchSource(input: SourceInput) {
  const result = await fetchSourceResponse(input);
  if (result.state !== "downloaded") throw Error("unexpected_not_modified");
  return result.bytes;
}
