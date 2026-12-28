import type { Dossier } from "./types.ts";
/** Removes tracking parameters and fragments from an HTTPS URL. */
export function getCanonicalUrl(input: string) {
  const url = new URL(input);
  if (url.protocol !== "https:") throw Error("https_required");
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    const isTracking =
      key.startsWith("utm_") || ["fbclid", "gclid"].includes(key);
    if (isTracking) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.href;
}
/** Returns the SHA-256 fingerprint of the UTF-8 input. */
export async function hashContent(content: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(content),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
/** Orders parliamentary groups by historical size, excluding non-attached members. */
export function getTopGroups(dossier: Dossier) {
  return [...(dossier.vote?.groups ?? [])]
    .filter((group) => !group.nonAttached)
    .sort((a, b) => b.size - a.size || a.id.localeCompare(b.id));
}
