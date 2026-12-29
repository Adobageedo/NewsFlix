import { ArchivePayloadSchema } from "../../_shared/contracts/schemas.ts";
import { OfficialRecordSchema } from "../../_shared/collectors/schemas.ts";
import {
  parseOfficialArchive,
  parseScrutins,
} from "../../_shared/collectors.ts";
import type { WorkerContext } from "../types.ts";
import { importOfficialRecord, importScrutin } from "./official.ts";
import { readOfficialArchivePage } from "../../_shared/collectors/archivePage.ts";
function isActor(raw: unknown) {
  return Boolean(OfficialRecordSchema.parse(raw).etatCivil);
}
const concurrency = 8;
/** Stops at the first failure, after the calls already started have settled. */
async function runConcurrently({
  items,
  run,
}: {
  items: unknown[];
  run: (item: unknown) => Promise<void>;
}) {
  for (let start = 0; start < items.length; start += concurrency) {
    const results = await Promise.allSettled(
      items.slice(start, start + concurrency).map(run),
    );
    for (const result of results)
      if (result.status === "rejected") throw result.reason;
  }
}
/** Processes a persistent archive batch and schedules its next bounded offset. */
export async function processArchive({
  payload,
  context,
}: {
  payload: unknown;
  context: WorkerContext;
}) {
  const archive = ArchivePayloadSchema.parse(payload);
  const { feed, path, hash, offset } = archive;
  const { store, storage } = context;
  const bytes = await storage.download(path);
  if (feed.format !== "scrutins" && feed.format !== "official_json")
    throw Error("held:archive_has_no_record_adapter");
  const page = archive.cursor
    ? readOfficialArchivePage({
        bytes,
        format: feed.format,
        cursor: archive.cursor,
        onlyPoliticalGroups: true,
      })
    : null;
  const records =
    page?.records ??
    (feed.format === "scrutins"
      ? parseScrutins(bytes)
      : parseOfficialArchive(bytes).sort(
          (a, b) => Number(isActor(a)) - Number(isActor(b)),
        ));
  if (!page && !records.length) throw Error("held:empty_official_archive");
  const batch = page ? records : records.slice(offset, offset + 20);
  if (feed.format === "scrutins")
    await runConcurrently({
      items: batch,
      run: (raw) => importScrutin({ raw, origin: feed.origin_id, store }),
    });
  else {
    const run = (raw: unknown) =>
      importOfficialRecord({
        raw,
        url: feed.url,
        origin: feed.origin_id,
        store,
      });
    // Memberships are only stored for groups that already exist.
    await runConcurrently({
      items: batch.filter((raw) => !isActor(raw)),
      run,
    });
    await runConcurrently({ items: batch.filter(isActor), run });
  }
  const isComplete = page ? page.next === null : offset + 20 >= records.length;
  if (isComplete) {
    if (archive.importId)
      await store.rpc({
        name: "complete_import",
        args: { p_import_id: archive.importId },
      });
    return;
  }
  await store.rpc({
    name: "enqueue_job",
    args: {
      p_key: page?.next
        ? `archive:${feed.id}:${hash}:${page.next.file}:${page.next.record}`
        : `archive:${hash}:${offset + 20}`,
      p_kind: "archive_batch",
      p_payload: {
        ...archive,
        offset: offset + 20,
        ...(page?.next ? { cursor: page.next } : {}),
      },
    },
  });
}
