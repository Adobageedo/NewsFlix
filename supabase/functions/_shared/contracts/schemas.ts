import { z } from "zod";
import { importRecordSchema } from "../../admin/schemas.ts";
import { Counts } from "../domain.ts";
import { archiveCursorSchema } from "../collectors/archivePage.ts";
export const VersionSchema = z.object({
  id: z.string(),
  hash: z.string(),
  content: z.string(),
  author: z.string().nullable(),
  current: z.boolean(),
  access: z.enum(["full", "preview", "unavailable"]),
  origin: z.string(),
  url: z.string().url(),
  /** True when the article was matched to a source citing the vote, without citing it itself. */
  linked: z.boolean().default(false),
  metadata: z
    .object({
      measureRefs: z.array(z.string()).default([]),
      kind: z.string().optional(),
      date: z.string().nullish(),
    })
    .passthrough()
    .default({}),
});
export const VersionsSchema = z.array(VersionSchema);
export const RecentArticlesSchema = z.array(
  z.object({
    id: z.string().uuid(),
    origin: z.string(),
    title: z.string(),
    excerpt: z.string(),
    date: z.string().nullable(),
    measureRefs: z.array(z.string()),
  }),
);
const officialMember = z.object({
  actorId: z.string(),
  mandateId: z.string(),
  groupId: z.string(),
  position: z.enum(["for", "against", "abstain", "nonVoting"]),
});
export const OfficialVoteSchema = z.object({
  id: z.string(),
  number: z.string(),
  legislature: z.number(),
  date: z.string(),
  title: z.string(),
  meaning: z.string(),
  legalEffect: z.string(),
  text: z.string().nullable(),
  dossierRef: z.string().nullable(),
  stage: z.string().nullable(),
  rectifications: z.array(
    officialMember.pick({ actorId: true, position: true }),
  ),
  totals: Counts.omit({ nonVoting: true }),
  groups: z.array(
    z.object({
      id: z.string(),
      size: z.number(),
      counts: Counts,
      members: z.array(officialMember),
    }),
  ),
});
export const VotesSchema = z.array(
  z.object({
    source_version: z.string(),
    group_names: z.record(z.string()),
    official: OfficialVoteSchema,
  }),
);
export const MembershipsSchema = z.array(
  z.object({
    actor_id: z.string(),
    group_id: z.string().nullable(),
    name: z.string(),
    valid_from: z.string(),
    valid_to: z.string().nullable(),
  }),
);
export const FeedSchema = z.object({
  id: z.string(),
  url: z.string().url(),
  origin_id: z.string(),
  access: z.enum(["full", "preview", "unavailable"]),
  allowed_hosts: z.array(z.string()),
  format: z.enum(["rss", "scrutins", "official_json", "official_archive"]),
});
export const JobSchema = z.object({
  id: z.string(),
  lease_token: z.string(),
  kind: z.string(),
  payload: z.unknown(),
});
export const PreparePayloadSchema = z.object({
  versionId: z.string().optional(),
  measureRefs: z.array(z.string()).optional(),
});
export const ArchivePayloadSchema = z.object({
  feed: FeedSchema,
  path: z.string(),
  hash: z.string(),
  offset: z.number().int().nonnegative(),
  importId: z.string().uuid().optional(),
  cursor: archiveCursorSchema.optional(),
});
export const ManualImportSchema = importRecordSchema.pick({
  id: true,
  kind: true,
  format: true,
  path: true,
  source_url: true,
  origin_id: true,
  author: true,
  measure_refs: true,
  status: true,
});
export const ManualImportPayloadSchema = z.object({
  importId: z.string().uuid(),
});
