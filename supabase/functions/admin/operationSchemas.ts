import { z } from "zod";

const count = z.number().int().nonnegative();
export const dataInventorySchema = z.object({
  documents: count,
  versions: count,
  pressArticles: count,
  actors: count,
  groups: count,
  scrutins: count,
  imports: count,
  publications: count,
  pendingRevisions: count,
  queuedJobs: count,
  heldJobs: count,
  assemblySources: count,
  pressSources: count,
  downloads: count,
  workerScheduled: z.boolean(),
  day: z.string().date(),
  sourcesToday: count,
});
export const fetchSourcesRequestSchema = z
  .object({
    action: z.literal("fetch_sources"),
    assembly: z.boolean(),
    press: z.boolean(),
  })
  .strict();
export const generateTodayRequestSchema = z
  .object({ action: z.literal("generate_today") })
  .strict();
export const fetchSourcesResultSchema = z.object({
  selected: count,
  queued: count,
  busy: count,
  assembly: count,
  press: count,
  workerScheduled: z.boolean(),
});
export const generateTodayResultSchema = z.object({
  day: z.string().date(),
  sourcesToday: count,
  eligible: count,
  queued: count,
  existing: count,
  remaining: count,
  workerScheduled: z.boolean(),
});
export const fetchSourcesResponseSchema = z.object({
  kind: z.literal("fetch_requested"),
  result: fetchSourcesResultSchema,
});
export const generateTodayResponseSchema = z.object({
  kind: z.literal("generation_requested"),
  result: generateTodayResultSchema,
});
