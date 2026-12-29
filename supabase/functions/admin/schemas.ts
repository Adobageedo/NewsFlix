import { z } from "zod";
import { isSupportedImport } from "./utils.ts";
import {
  dataInventorySchema,
  fetchSourcesRequestSchema,
  generateTodayRequestSchema,
  fetchSourcesResponseSchema,
  generateTodayResponseSchema,
} from "./operationSchemas.ts";

export const importKindSchema = z.enum([
  "debate",
  "amendment",
  "text",
  "scrutins",
  "actors",
]);
export const importFormatSchema = z.enum(["json", "xml", "text", "zip"]);
export const importRecordSchema = z.object({
  id: z.string().uuid(),
  filename: z.string(),
  kind: importKindSchema,
  format: importFormatSchema,
  path: z.string(),
  source_url: z.string().url(),
  origin_id: z.string().uuid(),
  author: z.string().nullable(),
  measure_refs: z.array(z.string()),
  status: z.enum(["uploading", "queued", "processing", "done", "held"]),
  created_at: z.string(),
  error: z.string().nullable(),
});
const officialHosts = new Set([
  "data.assemblee-nationale.fr",
  "www.assemblee-nationale.fr",
  "www.senat.fr",
  "data.senat.fr",
  "www.legifrance.gouv.fr",
]);
const sourceUrlSchema = z
  .string()
  .url()
  .max(2000)
  .refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      officialHosts.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
    );
  }, "Utilisez l’URL HTTPS de la source officielle.");
const createImportMetadataSchema = z
  .object({
    action: z.literal("create"),
    filename: z
      .string()
      .trim()
      .min(1)
      .max(150)
      .refine(
        (value) =>
          ![...value].some(
            (character) =>
              character.charCodeAt(0) < 32 ||
              character === "/" ||
              character === "\\",
          ),
        "Nom de fichier invalide.",
      ),
    kind: importKindSchema,
    format: importFormatSchema,
    size: z.number().int().positive().max(20_000_000),
    sourceUrl: sourceUrlSchema,
    author: z.string().trim().min(1).max(200).nullable(),
    measureRefs: z.array(z.string().trim().min(1).max(200)).max(20),
  })
  .strict();
export const createImportRequestSchema = createImportMetadataSchema.superRefine(
  (request, context) => {
    if (request.format !== "zip" && request.size > 4_000_000)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Les documents JSON, XML et TXT sont limités à 4 Mo.",
      });
    if (!isSupportedImport(request))
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Vérifiez le format du fichier et les références législatives exactes.",
      });
  },
);
const importActionSchema = z.object({ importId: z.string().uuid() });
export const adminRequestSchema = z.discriminatedUnion("action", [
  fetchSourcesRequestSchema,
  generateTodayRequestSchema,
  z.object({ action: z.literal("overview") }).strict(),
  createImportMetadataSchema,
  importActionSchema.extend({ action: z.literal("queue") }).strict(),
  importActionSchema.extend({ action: z.literal("retry") }).strict(),
]);
export const adminOverviewSchema = z.object({
  inventory: dataInventorySchema.optional(),
  sources: z
    .array(
      z.object({
        url: z.string().url(),
        format: z.string(),
        enabled: z.boolean(),
        intervalSeconds: z.number(),
        checkedAt: z.string().nullable(),
        lastSuccess: z.string().nullable(),
        bytes: z.number().nullable(),
        fileCount: z.number().nullable(),
        error: z.string().nullable(),
      }),
    )
    .optional(),
  imports: z.array(importRecordSchema),
  jobs: z.array(
    z.object({
      id: z.string().uuid(),
      kind: z.string(),
      state: z.string(),
      attempts: z.number().int(),
      error: z.string().nullable(),
      created_at: z.string(),
    }),
  ),
  pending: z.array(
    z.object({
      id: z.string().uuid(),
      reason: z.string().nullable(),
      created_at: z.string(),
    }),
  ),
});
export const signedUploadSchema = z.object({
  path: z.string(),
  token: z.string().min(1),
});
export const adminResponseSchema = z.discriminatedUnion("kind", [
  fetchSourcesResponseSchema,
  generateTodayResponseSchema,
  z.object({ kind: z.literal("overview"), overview: adminOverviewSchema }),
  z.object({
    kind: z.literal("created"),
    import: importRecordSchema,
    upload: signedUploadSchema,
  }),
  z.object({ kind: z.literal("queued"), importId: z.string().uuid() }),
  z.object({ kind: z.literal("retried"), importId: z.string().uuid() }),
  z.object({ kind: z.literal("error"), code: z.string(), message: z.string() }),
]);
