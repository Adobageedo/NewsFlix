import { ArchiveEnvelopeSchema } from "../../_shared/collectors/schemas.ts";
import type { ManualImport, Store } from "../../_shared/contracts/types.ts";
import { importOfficialRecord, importScrutin } from "./official.ts";
/** Imports one recognized official JSON record with its supplied provenance. */
export async function importManualOfficial({
  source,
  bytes,
  store,
}: {
  source: ManualImport;
  bytes: Uint8Array;
  store: Store;
}) {
  if (source.format !== "json")
    throw Error("held:official_json_or_archive_required");
  const value: unknown = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(bytes),
  );
  const envelope = ArchiveEnvelopeSchema.parse(value);
  switch (source.kind) {
    case "scrutins":
      await importScrutin({
        raw: envelope.scrutin ?? value,
        origin: source.origin_id,
        store,
      });
      return;
    case "actors":
      await importOfficialRecord({
        raw: envelope.acteur ?? envelope.organe ?? value,
        url: source.source_url,
        origin: source.origin_id,
        store,
      });
      return;
    default:
      throw Error("held:official_import_kind_required");
  }
}
