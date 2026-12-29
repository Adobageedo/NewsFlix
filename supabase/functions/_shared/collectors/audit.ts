import { z } from "zod";
import {
  indexOfficialArchive,
  readOfficialArchivePage,
  type ArchiveCursor,
  isActorAuxiliaryEntry,
} from "./archivePage.ts";
import { normalizeScrutin } from "./official.ts";
import { OfficialRecordSchema, RawActorSchema } from "./schemas.ts";
import { hasNominalCounts } from "../domain/vote.ts";
import type { OfficialSource } from "./sources.ts";
import { assertInstanceOf } from "../contracts/utils.ts";

const organSchema = z.object({ uid: z.string(), codeType: z.string().min(1) });
const groupSchema = organSchema.extend({
  codeType: z.literal("GP"),
  libelle: z.string().min(1),
  legislature: z.coerce.number().int().positive(),
  viMoDe: z.object({
    dateDebut: z.string().date(),
    dateFin: z.string().date().nullable(),
  }),
});
function auditRecord({
  raw,
  source,
}: {
  raw: unknown;
  source: OfficialSource;
}) {
  if (source.format === "scrutins") {
    const vote = normalizeScrutin(raw);
    if (vote.legislature !== source.legislature)
      throw Error("wrong_legislature");
    const hasConsistentVotes = vote.groups.every((group) =>
      hasNominalCounts({
        ...group,
        positions: group.members.map((member) => member.position),
      }),
    );
    return hasConsistentVotes ? "scrutin" : "inconsistentScrutin";
  }
  const record = OfficialRecordSchema.parse(raw);
  if (record.etatCivil !== undefined) {
    RawActorSchema.parse(raw);
    return "actor";
  }
  const organ = organSchema.parse(raw);
  if (organ.codeType !== "GP") return "organ";
  if (groupSchema.parse(raw).legislature > source.legislature)
    throw Error("future_group_legislature");
  return "group";
}

/** Checks every recognized record before a source can be enabled; raw archives remain uninterpreted. */
export async function auditOfficialArchive({
  bytes,
  source,
}: {
  bytes: Uint8Array;
  source: OfficialSource;
}) {
  const files = indexOfficialArchive(bytes);
  if (!files.length) throw Error("empty_official_archive");
  const counts = {
    scrutin: 0,
    inconsistentScrutin: 0,
    actor: 0,
    group: 0,
    organ: 0,
  };
  if (source.format !== "official_archive") {
    let cursor: ArchiveCursor | null = { file: 0, record: 0 };
    while (cursor) {
      const page = readOfficialArchivePage({
        bytes,
        format: source.format,
        cursor,
        index: files,
      });
      for (const [position, raw] of page.records.entries()) {
        try {
          counts[auditRecord({ raw, source })]++;
        } catch (error) {
          assertInstanceOf(error, Error);
          if (!(error instanceof z.ZodError)) throw error;
          const keys = Object.keys(z.record(z.unknown()).parse(raw)).slice(
            0,
            20,
          );
          throw Error(
            `${page.locations[position]?.slice(0, 200)} [champs: ${keys.join(", ")}] : ${error.issues
              .slice(0, 5)
              .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
              .join("; ")}`,
          );
        }
      }
      cursor = page.next;
    }
    if (source.format === "official_json" && (!counts.actor || !counts.group))
      throw Error("actors_and_groups_required");
    if (source.format === "scrutins" && !counts.scrutin)
      throw Error("scrutins_required");
  }
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  const hash = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  let unparsedFiles = 0;
  if (source.format === "official_json")
    unparsedFiles = files.filter((file) =>
      isActorAuxiliaryEntry(file.name),
    ).length;
  if (source.format === "official_archive") unparsedFiles = files.length;
  return {
    hash,
    bytes: bytes.length,
    files: files.length,
    unparsedFiles,
    counts,
    mode: source.format === "official_archive" ? "archive_only" : "parsed",
  };
}
