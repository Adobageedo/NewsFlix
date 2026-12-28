import { z } from "zod";
import type { Job } from "../../_shared/contracts/types.ts";
import { prepareDossier } from "../../_shared/pipeline.ts";
import type { WorkerContext } from "../types.ts";
import { collectFeed } from "./collect.ts";
import { processArchive } from "./archive.ts";
import { processManualImport } from "./manual.ts";
import { importScrutin } from "./official.ts";
const legacyVotePayloadSchema = z.object({
  raw: z.unknown(),
  origin: z.string(),
});
/** Executes one persisted job using parsed, job-specific input. */
export async function processJob({
  job,
  context,
}: {
  job: Job;
  context: WorkerContext;
}) {
  switch (job.kind) {
    case "collect":
      return collectFeed({ payload: job.payload, context });
    case "archive_batch":
      return processArchive({ payload: job.payload, context });
    case "manual_import":
      return processManualImport({ payload: job.payload, context });
    case "prepare":
      await prepareDossier({
        store: context.store,
        model: context.model,
        limits: context.limits,
        job,
      });
      return;
    case "vote": {
      const payload = legacyVotePayloadSchema.parse(job.payload);
      return importScrutin({
        raw: payload.raw,
        origin: payload.origin,
        store: context.store,
      });
    }
    default:
      throw Error("held:unknown_job_kind");
  }
}
