type SourceInput = {
  url: string;
  allowedHosts: string[];
  maxBytes?: number;
  etag?: string | null;
  lastModified?: string | null;
  timeoutMs?: number;
  attemptMs?: number;
};
const maxAttempts = 10;
type Progress = { chunks: Uint8Array[]; size: number };
async function readBody({
  body,
  progress,
  maxBytes,
}: {
  body: ReadableStream<Uint8Array>;
  progress: Progress;
  maxBytes: number;
}) {
  const reader = body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    progress.size += value.length;
    if (progress.size > maxBytes) {
      await reader.cancel();
      throw Error("source_too_large");
    }
    progress.chunks.push(value);
  }
}
function joinChunks({ chunks, size }: Progress) {
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}
function isInterrupted(error: unknown) {
  if (error instanceof DOMException) return true;
  if (error instanceof TypeError) return true;
  return error instanceof Error && error.message === "terminated";
}
/** Downloads a bounded HTTPS source without redirects, resuming the same file when the server stalls. */
export async function fetchSourceResponse({
  url,
  allowedHosts,
  maxBytes = 2_000_000,
  etag,
  lastModified,
  timeoutMs = 15000,
  attemptMs = 10000,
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
  const deadline = AbortSignal.timeout(timeoutMs);
  const progress: Progress = { chunks: [], size: 0 };
  let resumeTag: string | null = null;
  for (let attempt = 1; ; attempt++) {
    if (resumeTag && progress.size) {
      headers.delete("If-None-Match");
      headers.delete("If-Modified-Since");
      headers.set("Range", `bytes=${progress.size}-`);
      headers.set("If-Range", resumeTag);
    }
    try {
      const response = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.any([deadline, AbortSignal.timeout(attemptMs)]),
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
      const isResumed =
        response.status === 206 &&
        response.headers
          .get("content-range")
          ?.startsWith(`bytes ${progress.size}-`);
      if (response.status === 206 && !isResumed)
        throw Error("unexpected_source_range");
      if (!isResumed) Object.assign(progress, { chunks: [], size: 0 });
      const remaining = Number(response.headers.get("content-length"));
      if (progress.size + remaining > maxBytes) throw Error("source_too_large");
      if (!response.body) throw Error("source_body_missing");
      // A weak validator cannot prove that two byte ranges belong to the same file.
      resumeTag = validators.etag?.startsWith("W/") ? null : validators.etag;
      await readBody({ body: response.body, progress, maxBytes });
      return {
        state: "downloaded",
        bytes: joinChunks(progress),
        ...validators,
      } as const;
    } catch (error) {
      const canRetry =
        isInterrupted(error) && !deadline.aborted && attempt < maxAttempts;
      if (!canRetry) throw error;
    }
  }
}
/** Downloads a bounded source without accepting an unrequested cache-only response. */
export async function fetchSource(input: SourceInput) {
  const result = await fetchSourceResponse(input);
  if (result.state !== "downloaded") throw Error("unexpected_not_modified");
  return result.bytes;
}
