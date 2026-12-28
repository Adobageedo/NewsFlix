import { FeedSchema } from "../../_shared/contracts/schemas.ts";
import {
  extractMeasureRefs,
  fetchSource,
  parseFeed,
} from "../../_shared/collectors.ts";
import { ingestDocument } from "../../_shared/pipeline.ts";
import type { WorkerContext } from "../types.ts";
/** Collects one configured feed and schedules bounded private-archive batches. */
export async function collectFeed({
  payload,
  context,
}: {
  payload: unknown;
  context: WorkerContext;
}) {
  const feed = FeedSchema.parse(payload);
  const maxBytes = feed.format === "rss" ? 2_000_000 : 60_000_000;
  const bytes = await fetchSource({
    url: feed.url,
    allowedHosts: feed.allowed_hosts,
    maxBytes,
  });
  const { store, storage } = context;
  if (feed.format === "rss") {
    for (const source of parseFeed(new TextDecoder().decode(bytes)))
      await ingestDocument({
        store,
        document: {
          ...source,
          origin: feed.origin_id,
          access: feed.access,
          metadata: {
            title: source.title,
            date: source.date,
            measureRefs: extractMeasureRefs(source.content),
          },
        },
      });
    return;
  }
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const path = `${feed.id}/${hash}.zip`;
  await storage.upload({ path, bytes });
  await store.rpc({
    name: "enqueue_job",
    args: {
      p_key: `archive:${hash}:0`,
      p_kind: "archive_batch",
      p_payload: { feed, path, hash, offset: 0 },
    },
  });
}
