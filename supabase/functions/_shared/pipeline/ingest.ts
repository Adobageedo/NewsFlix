import { z } from "zod";
import { getCanonicalUrl, hashContent } from "../domain.ts";
import type { Store } from "../contracts/types.ts";
import type { IngestDocument } from "./types.ts";
/** Versions a source document without changing an identical previously imported version. */
export async function ingestDocument({
  store,
  document,
}: {
  store: Store;
  document: IngestDocument;
}) {
  const { content, author, access, metadata } = document;
  const result = await store.rpc({
    name: "ingest_document",
    args: {
      p_url: getCanonicalUrl(document.url),
      p_origin: document.origin,
      p_hash: await hashContent(
        JSON.stringify([content, author, access, metadata]),
      ),
      p_content: content,
      p_author: author,
      p_access: access,
      p_metadata: metadata,
    },
  });
  return z.string().uuid().parse(result);
}
