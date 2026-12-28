import { z } from "zod";
import { XMLParser } from "fast-xml-parser";
import {
  ManualImportPayloadSchema,
  ManualImportSchema,
} from "../../_shared/contracts/schemas.ts";
import type { ManualImport } from "../../_shared/contracts/types.ts";
import { ingestDocument } from "../../_shared/pipeline.ts";
import { importManualOfficial } from "./manualOfficial.ts";
import type { WorkerContext } from "../types.ts";
const jsonDocumentSchema = z.object({ content: z.string().min(1) });
const xmlDocumentSchema = z.object({
  document: z.object({ content: z.string().min(1) }),
});
/** Extracts an explicitly structured document body without guessing who authored it. */
export function parseManualDocument({
  format,
  bytes,
}: {
  format: ManualImport["format"];
  bytes: Uint8Array;
}) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  switch (format) {
    case "text":
      return z.string().trim().min(1).parse(text);
    case "json":
      return jsonDocumentSchema.parse(JSON.parse(text)).content;
    case "xml":
      return xmlDocumentSchema.parse(
        new XMLParser({ processEntities: false }).parse(text),
      ).document.content;
    case "zip":
      throw Error("held:archive_requires_official_import_kind");
  }
}
async function scheduleManualArchive({
  source,
  context,
}: {
  source: ManualImport;
  context: WorkerContext;
}) {
  if (source.kind !== "scrutins" && source.kind !== "actors")
    throw Error("held:unsupported_manual_archive_kind");
  const format = source.kind === "scrutins" ? "scrutins" : "official_json";
  const feed = {
    id: source.id,
    url: source.source_url,
    origin_id: source.origin_id,
    access: "full",
    allowed_hosts: [new URL(source.source_url).hostname],
    format,
  };
  await context.store.rpc({
    name: "enqueue_job",
    args: {
      p_key: `manual-archive:${source.id}:0`,
      p_kind: "archive_batch",
      p_payload: {
        feed,
        path: source.path,
        hash: source.id,
        offset: 0,
        importId: source.id,
      },
    },
  });
}
/** Imports an administrator-provided source and records completion under its job lease. */
export async function processManualImport({
  payload,
  context,
}: {
  payload: unknown;
  context: WorkerContext;
}) {
  const { importId } = ManualImportPayloadSchema.parse(payload);
  const { store, storage } = context;
  const source = ManualImportSchema.parse(
    await store.rpc({ name: "get_import", args: { p_import_id: importId } }),
  );
  if (source.format === "zip") {
    await scheduleManualArchive({ source, context });
    return;
  }
  const bytes = await storage.download(source.path);
  if (bytes.length > 4_000_000) throw Error("held:manual_document_too_large");
  if (source.kind === "scrutins" || source.kind === "actors") {
    await importManualOfficial({ source, bytes, store });
    await store.rpc({
      name: "complete_import",
      args: { p_import_id: importId },
    });
    return;
  }
  const hasDocumentKind = ["debate", "amendment", "text"].includes(source.kind);
  if (!hasDocumentKind) throw Error("held:official_archive_required");
  if (!source.measure_refs.length)
    throw Error("held:precise_measure_reference_required");
  const content = parseManualDocument({ format: source.format, bytes });
  await ingestDocument({
    store,
    document: {
      url: source.source_url,
      origin: source.origin_id,
      content,
      author: source.author,
      access: "full",
      metadata: {
        measureRefs: source.measure_refs,
        kind: source.kind,
        importId,
      },
    },
  });
  await store.rpc({ name: "complete_import", args: { p_import_id: importId } });
}
