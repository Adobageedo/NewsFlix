import { unzipSync, strFromU8 } from "fflate";
import { z } from "zod";
import { ArchiveEnvelopeSchema } from "./schemas.ts";

export const archiveCursorSchema = z.object({
  file: z.number().int().nonnegative(),
  record: z.number().int().nonnegative(),
});
export type ArchiveCursor = z.infer<typeof archiveCursorSchema>;
type ArchiveFile = { name: string; size: number };
function isOrgan(name: string) {
  return /(?:^|\/)(?:organe\/|PO)/.test(name);
}
/** Recognized recusal and country metadata remain archived without being interpreted as actors. */
export function isActorAuxiliaryEntry(name: string) {
  return /(?:^|\/)(?:deport\/DPTR|pays\/GOP)[^/]+\.json$/i.test(name);
}

/** Indexes bounded ZIP entries, groups first then most recent identifiers, without expanding their contents. */
export function indexOfficialArchive(bytes: Uint8Array) {
  if (bytes.length > 60_000_000) throw Error("archive_too_large");
  const files: ArchiveFile[] = [];
  let expanded = 0;
  let count = 0;
  const names = new Set<string>();
  unzipSync(bytes, {
    filter: (file) => {
      count++;
      expanded += file.originalSize;
      if (count > 100000 || expanded > 1_000_000_000)
        throw Error("archive_expansion_too_large");
      if (!/\.(json|xml)$/i.test(file.name)) return false;
      if (names.has(file.name)) throw Error("archive_duplicate_entry");
      names.add(file.name);
      if (file.originalSize > 4_000_000) throw Error("archive_entry_too_large");
      files.push({ name: file.name, size: file.originalSize });
      return false;
    },
  });
  return files.sort((a, b) => {
    const order = Number(isOrgan(b.name)) - Number(isOrgan(a.name));
    return order || b.name.localeCompare(a.name, "en", { numeric: true });
  });
}
function readRecords({
  data,
  format,
}: {
  data: Uint8Array | undefined;
  format: "scrutins" | "official_json";
}): unknown[] {
  if (!data) throw Error("archive_entry_missing");
  const envelope = ArchiveEnvelopeSchema.parse(JSON.parse(strFromU8(data)));
  const raw =
    format === "scrutins"
      ? (envelope.scrutin ?? envelope.scrutins?.scrutin ?? envelope)
      : (envelope.acteur ?? envelope.organe ?? envelope.document ?? envelope);
  return Array.isArray(raw) ? raw : [raw];
}

/** Reads at most twenty records and eight megabytes of entries with a resumable cursor. */
export function readOfficialArchivePage({
  bytes,
  format,
  cursor,
  index,
}: {
  bytes: Uint8Array;
  format: "scrutins" | "official_json";
  cursor: ArchiveCursor;
  index?: ReturnType<typeof indexOfficialArchive>;
}) {
  const files = (index ?? indexOfficialArchive(bytes)).filter((file) => {
    if (!/\.json$/i.test(file.name)) return false;
    return format !== "official_json" || !isActorAuxiliaryEntry(file.name);
  });
  if (!files.length) throw Error("held:empty_official_archive");
  const records: unknown[] = [];
  const locations: string[] = [];
  let consumed = 0;
  let fileIndex = cursor.file;
  let recordIndex = cursor.record;
  if (fileIndex >= files.length) throw Error("held:invalid_archive_cursor");
  const selectedNames = new Set<string>();
  for (const file of files.slice(fileIndex, fileIndex + 20)) {
    if (consumed && consumed + file.size > 8_000_000) break;
    consumed += file.size;
    selectedNames.add(file.name);
  }
  const contents = unzipSync(bytes, {
    filter: (file) => selectedNames.has(file.name),
  });
  while (
    fileIndex < files.length &&
    records.length < 20 &&
    fileIndex < cursor.file + selectedNames.size
  ) {
    const file = files[fileIndex];
    if (!file) throw Error("archive_entry_missing");
    const values = readRecords({ data: contents[file.name], format });
    if (recordIndex >= values.length)
      throw Error("held:invalid_archive_cursor");
    const selected = values.slice(
      recordIndex,
      recordIndex + 20 - records.length,
    );
    records.push(...selected);
    locations.push(...selected.map(() => file.name));
    recordIndex += selected.length;
    if (recordIndex === values.length) {
      fileIndex++;
      recordIndex = 0;
    }
  }
  const next =
    fileIndex < files.length ? { file: fileIndex, record: recordIndex } : null;
  return { records, locations, next, fileCount: files.length };
}
