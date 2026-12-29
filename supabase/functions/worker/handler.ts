import { z } from "zod";
import {
  JobSchema,
  ManualImportPayloadSchema,
  ArchivePayloadSchema,
} from "../_shared/contracts/schemas.ts";
import { assertInstanceOf } from "../_shared/contracts/utils.ts";
import type { Job, Store } from "../_shared/contracts/types.ts";
import { createStore, createArchiveStorage } from "./store.ts";
import { processJob } from "./jobs/index.ts";
import { hasWorkerAuthorization } from "./auth.ts";
import type { WorkerContext, WorkerClient } from "./types.ts";
const requestSchema = z.object({
  action: z.enum(["collect", "work", "health"]),
});
type HandlerInput = {
  request: Request;
  client: WorkerClient;
  secret: string;
  now: number;
  model: WorkerContext["model"];
  limits: WorkerContext["limits"];
};
function getImportId(job: Job) {
  if (job.kind === "manual_import")
    return ManualImportPayloadSchema.safeParse(job.payload).data?.importId;
  if (job.kind === "archive_batch")
    return ArchivePayloadSchema.safeParse(job.payload).data?.importId;
  return undefined;
}
async function recordJobFailure({
  store,
  job,
  reason,
}: {
  store: Store;
  job: Job | undefined;
  reason: string;
}) {
  if (!job) return;
  if (job.kind === "collect") {
    const feed = z.object({ id: z.string().uuid() }).safeParse(job.payload);
    if (feed.success)
      await store.rpc({
        name: "record_feed_collection",
        args: {
          p_feed: feed.data.id,
          p_result: { state: "failed", error: reason },
        },
      });
  }
  const importId = getImportId(job);
  if (importId)
    await store.rpc({
      name: "complete_import",
      args: { p_import_id: importId, p_error: reason },
    });
  await store.rpc({
    name: "finish_job",
    args: {
      p_id: job.id,
      p_token: job.lease_token,
      p_error: reason,
      p_hold: reason.startsWith("held:"),
    },
  });
}
/** Authenticates an invocation and processes at most one leased persistent job. */
export async function handleWorkerRequest({
  request,
  client,
  secret,
  model,
  limits,
}: HandlerInput) {
  if (request.method !== "POST")
    return new Response("Method not allowed", { status: 405 });
  const isAuthorized = await hasWorkerAuthorization({
    authorization: request.headers.get("authorization") ?? "",
    secret,
  });
  if (!isAuthorized) return new Response("Unauthorized", { status: 401 });
  const input: unknown = await request.json().catch(() => null);
  const body = requestSchema.safeParse(input);
  if (!body.success)
    return Response.json({ state: "invalid_request" }, { status: 400 });
  if (body.data.action === "health")
    return Response.json({ state: "ready", collectionVersion: 1 });
  let job: Job | undefined;
  let store = createStore({ client });
  try {
    if (body.data.action === "collect")
      await store.rpc({ name: "queue_due_feeds", args: {} });
    const jobs = z
      .array(JobSchema)
      .parse(await store.rpc({ name: "claim_job", args: {} }));
    job = jobs[0];
    if (!job) return Response.json({ state: "idle" });
    store = createStore({ client, job });
    const context = {
      store,
      storage: createArchiveStorage(client),
      model,
      limits,
    };
    await processJob({ job, context });
    await store.rpc({
      name: "finish_job",
      args: { p_id: job.id, p_token: job.lease_token },
    });
    return Response.json({ state: "processed", job: job.id });
  } catch (error) {
    assertInstanceOf(error, Error);
    const reason =
      error instanceof z.ZodError
        ? "held:invalid_source_or_job_data"
        : error.message.replace(/https?:\/\/\S+/g, "[url]").slice(0, 500);
    await recordJobFailure({ store, job, reason });
    console.error(
      JSON.stringify({ event: "job_failed", job: job?.id, reason }),
    );
    return Response.json(
      { state: "failed", reason: "See server job history" },
      { status: 503 },
    );
  }
}
