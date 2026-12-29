import type { z } from "zod";
import type {
  ArchivePayloadSchema,
  FeedSchema,
  JobSchema,
  ManualImportSchema,
  MembershipsSchema,
  RecentArticlesSchema,
  VersionSchema,
  VotesSchema,
} from "./schemas.ts";
export type SourceVersion = z.infer<typeof VersionSchema>;
export type RecentArticle = z.infer<typeof RecentArticlesSchema>[number];
export type StoredVote = z.infer<typeof VotesSchema>[number];
export type Membership = z.infer<typeof MembershipsSchema>[number];
export type Feed = z.infer<typeof FeedSchema>;
export type Job = z.infer<typeof JobSchema>;
export type ArchivePayload = z.infer<typeof ArchivePayloadSchema>;
export type ManualImport = z.infer<typeof ManualImportSchema>;
export type RpcName =
  | "candidate_versions"
  | "candidate_versions_for_measure"
  | "data_inventory"
  | "recent_articles"
  | "link_articles"
  | "candidate_votes"
  | "candidate_memberships"
  | "ai_cached"
  | "reserve_ai"
  | "save_revision"
  | "ingest_document"
  | "editorial_read"
  | "claim_job"
  | "finish_job"
  | "enqueue_job"
  | "store_vote"
  | "store_actor"
  | "store_group"
  | "get_import"
  | "feed_cache"
  | "record_feed_collection"
  | "queue_due_feeds"
  | "enable_official_automation"
  | "configure_press_sources"
  | "official_source_status"
  | "complete_import";
export type RpcRequest = { name: RpcName; args: Record<string, unknown> };
export interface Store {
  rpc(request: RpcRequest): Promise<unknown>;
}
