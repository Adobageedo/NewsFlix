import { z } from "zod";
import { FeedSchema } from "../../_shared/contracts/schemas.ts";
import { fetchSourceResponse } from "../../_shared/collectors/fetch.ts";
import { collectChangedSource } from "./collectChanged.ts";
import type { WorkerContext } from "../types.ts";
const cacheSchema = z.object({
  enabled: z.boolean(),
  url: z.string(),
  format: z.string(),
  etag: z.string().nullable(),
  last_modified: z.string().nullable(),
  hash: z.string().nullable(),
});

/** Collects changed sources, preserving immutable archives and resumable import jobs. */
export async function collectFeed({
  payload,
  context,
}: {
  payload: unknown;
  context: WorkerContext;
}) {
  const feed = FeedSchema.parse(payload);
  const { store } = context;
  const cache = cacheSchema.parse(
    await store.rpc({ name: "feed_cache", args: { p_feed: feed.id } }),
  );
  if (!cache.enabled) throw Error("held:source_disabled");
  if (cache.url !== feed.url || cache.format !== feed.format)
    throw Error("held:source_configuration_changed");
  const response = await fetchSourceResponse({
    url: feed.url,
    allowedHosts: feed.allowed_hosts,
    maxBytes: feed.format === "rss" ? 2_000_000 : 60_000_000,
    timeoutMs: feed.format === "rss" ? 15000 : 45000,
    etag: cache.etag,
    lastModified: cache.last_modified,
  });
  if (response.state === "not_modified") {
    await store.rpc({
      name: "record_feed_collection",
      args: { p_feed: feed.id, p_result: response },
    });
    return;
  }
  const { bytes, etag, lastModified } = response;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const result = {
    state: "downloaded",
    hash,
    etag,
    lastModified,
    bytes: bytes.length,
  };
  if (cache.hash === hash) {
    await store.rpc({
      name: "record_feed_collection",
      args: { p_feed: feed.id, p_result: result },
    });
    return;
  }
  const details = await collectChangedSource({ feed, bytes, hash, context });
  await store.rpc({
    name: "record_feed_collection",
    args: {
      p_feed: feed.id,
      p_result: { ...result, ...details },
    },
  });
}
