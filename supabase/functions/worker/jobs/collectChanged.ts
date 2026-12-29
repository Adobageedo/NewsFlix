import type { Feed } from "../../_shared/contracts/types.ts";
import { parseFeed } from "../../_shared/collectors.ts";
import { indexOfficialArchive } from "../../_shared/collectors/archivePage.ts";
import { ingestDocument } from "../../_shared/pipeline.ts";
import { linkRelatedArticles } from "../../_shared/pipeline/related.ts";
import type { WorkerContext } from "../types.ts";

/** Stores changed feed content and schedules only formats with a record adapter. */
export async function collectChangedSource({
  feed,
  bytes,
  hash,
  context,
}: {
  feed: Feed;
  bytes: Uint8Array;
  hash: string;
  context: WorkerContext;
}): Promise<{ path?: string; fileCount?: number }> {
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
            measureRefs: source.measureRefs,
          },
        },
      });
    await linkRelatedArticles(store);
    return {};
  }
  const files = indexOfficialArchive(bytes);
  if (!files.length) throw Error("held:empty_official_archive");
  const path = `${feed.id}/${hash}.zip`;
  await storage.upload({ path, bytes });
  if (feed.format !== "official_archive")
    await store.rpc({
      name: "enqueue_job",
      args: {
        p_key: `archive:${feed.id}:${hash}:0:0`,
        p_kind: "archive_batch",
        p_payload: {
          feed,
          path,
          hash,
          offset: 0,
          cursor: { file: 0, record: 0 },
        },
      },
    });
  return { path, fileCount: files.length };
}
