import type { SupabaseClient } from "@supabase/supabase-js";
import type { RpcName } from "../_shared/contracts/types.ts";
import type { Model } from "../_shared/ai.ts";
import type { Store } from "../_shared/contracts/types.ts";
import type { Limits } from "../_shared/pipeline/types.ts";
export interface ArchiveStorage {
  upload(input: { path: string; bytes: Uint8Array }): Promise<void>;
  download(path: string): Promise<Uint8Array>;
}
export type WorkerContext = {
  store: Store;
  storage: ArchiveStorage;
  model: Model;
  limits: Limits;
};

export type WorkerDatabase = {
  public: {
    Tables: Record<never, never>;
    Views: Record<never, never>;
    Functions: {
      [NAME in RpcName]: { Args: Record<string, unknown>; Returns: unknown };
    };
  };
};
export type WorkerClient = SupabaseClient<WorkerDatabase>;
