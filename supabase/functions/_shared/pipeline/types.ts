import type { Model } from "../ai.ts";
import type { Job, Store } from "../contracts/types.ts";
export type Limits = { calls: number; tokens: number; model: string };
export type PrepareInput = {
  store: Store;
  model: Model;
  job: Pick<Job, "id" | "lease_token" | "payload">;
  limits: Limits;
};
export type IngestDocument = {
  url: string;
  origin: string;
  content: string;
  author: string | null;
  access: "full" | "preview" | "unavailable";
  metadata: Record<string, unknown>;
};
