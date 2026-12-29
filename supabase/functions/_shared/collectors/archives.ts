import { unzipSync, strFromU8 } from "fflate";
import { ArchiveEnvelopeSchema } from "./schemas.ts";
import { isActorDeclarationEntry } from "./archivePage.ts";
function parseArchiveDocuments({
  bytes,
  omitDeclarations = false,
}: {
  bytes: Uint8Array;
  omitDeclarations?: boolean;
}): unknown[] {
  let expanded = 0;
  const files = unzipSync(bytes, {
    filter: (file) => {
      expanded += file.originalSize;
      if (expanded > 60_000_000) throw Error("archive_expansion_too_large");
      if (file.originalSize > 4_000_000) throw Error("archive_entry_too_large");
      return (
        file.name.endsWith(".json") &&
        (!omitDeclarations || !isActorDeclarationEntry(file.name))
      );
    },
  });
  return Object.values(files).map((data) => JSON.parse(strFromU8(data)));
}
function getEntries(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value;
  return [value];
}
/** Extracts scrutiny records from bounded official JSON archives. */
export function parseScrutins(bytes: Uint8Array): unknown[] {
  return parseArchiveDocuments({ bytes }).flatMap((raw) => {
    const envelope = ArchiveEnvelopeSchema.parse(raw);
    return getEntries(envelope.scrutin ?? envelope.scrutins?.scrutin ?? raw);
  });
}
/** Extracts actor, organ and document records from bounded official archives. */
export function parseOfficialArchive(bytes: Uint8Array): unknown[] {
  return parseArchiveDocuments({ bytes, omitDeclarations: true }).flatMap(
    (raw) => {
      const envelope = ArchiveEnvelopeSchema.parse(raw);
      return getEntries(
        envelope.acteur ?? envelope.organe ?? envelope.document ?? raw,
      );
    },
  );
}
