import type { Job, Store } from "../_shared/contracts/types.ts";
import type { ArchiveStorage, WorkerClient } from "./types.ts";

const leasedMutations = [
  "ingest_document",
  "store_vote",
  "store_actor",
  "store_group",
  "complete_import",
  "record_feed_collection",
];
/** Adapts the Supabase transport and applies the current fencing token to protected writes. */
export function createStore({
  client,
  job,
}: {
  client: WorkerClient;
  job?: Job;
}): Store {
  return {
    async rpc({ name, args }): Promise<unknown> {
      const hasLease = job && leasedMutations.includes(name);
      const payload = hasLease
        ? { ...args, p_job: job.id, p_token: job.lease_token }
        : args;
      const { data, error } = await client.rpc(name, payload);
      if (error) throw Error(error.message);
      return data;
    },
  };
}
/** Adapts the private archive bucket without exposing uploaded data publicly. */
export function createArchiveStorage(client: WorkerClient): ArchiveStorage {
  return {
    async upload({ path, bytes }) {
      const { error } = await client.storage
        .from("prisme-imports")
        .upload(path, bytes, { contentType: "application/zip", upsert: false });
      if (error && !error.message.toLowerCase().includes("already exists"))
        throw Error(error.message);
    },
    async download(path) {
      const { data, error } = await client.storage
        .from("prisme-imports")
        .download(path);
      if (error) throw Error(error.message);
      if (!data) throw Error("archive_body_missing");
      return new Uint8Array(await data.arrayBuffer());
    },
  };
}
