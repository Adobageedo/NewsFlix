import type { CreateImportRequest } from "./types.ts";

/** A browser origin approved for cross-origin administrator requests. */
export function isAllowedOrigin({
  origin,
  allowedOrigins,
}: {
  origin: string | null;
  allowedOrigins: string[];
}) {
  if (origin === null) return true;
  return allowedOrigins.includes(origin);
}

/** CORS headers restricted to the exact approved browser origin. */
export function getCorsHeaders(origin: string | null) {
  const headers = new Headers({ Vary: "Origin", "Cache-Control": "no-store" });
  if (origin === null) return headers;
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "authorization, apikey, content-type, x-client-info",
  );
  headers.set("Access-Control-Max-Age", "600");
  return headers;
}

/** Whether the supplied filename and source metadata can enter the selected importer. */
export function isSupportedImport(request: CreateImportRequest) {
  if (request.format !== "zip" && request.size > 4_000_000) return false;
  const expectedSuffix =
    request.format === "text" ? ".txt" : `.${request.format}`;
  const hasExpectedSuffix = request.filename
    .toLowerCase()
    .endsWith(expectedSuffix);
  if (!hasExpectedSuffix) return false;
  const requiresMeasure = ["debate", "amendment", "text"].includes(
    request.kind,
  );
  if (requiresMeasure && request.measureRefs.length === 0) return false;
  const requiresArchive = ["scrutins", "actors"].includes(request.kind);
  if (
    requiresArchive &&
    !["data.assemblee-nationale.fr", "www.assemblee-nationale.fr"].includes(
      new URL(request.sourceUrl).hostname,
    )
  )
    return false;
  if (requiresArchive && !["json", "zip"].includes(request.format))
    return false;
  if (requiresMeasure && request.format === "zip") return false;
  return true;
}

/** A bounded JSON request value, or undefined when syntax or size is invalid. */
export async function readRequestValue(request: Request): Promise<unknown> {
  if (!request.body) return undefined;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.length;
    if (length > 32_000) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(chunk.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return value;
  } catch {
    return undefined;
  }
}
