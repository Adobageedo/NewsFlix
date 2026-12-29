import type { z } from "zod";
import type {
  adminOverviewSchema,
  adminRequestSchema,
  adminResponseSchema,
  createImportRequestSchema,
  importRecordSchema,
  signedUploadSchema,
} from "./schemas.ts";
import type {
  fetchSourcesResultSchema,
  generateTodayResultSchema,
} from "./operationSchemas.ts";

export type AdminRequest = z.infer<typeof adminRequestSchema>;
export type AdminResponse = z.infer<typeof adminResponseSchema>;
export type CreateImportRequest = z.infer<typeof createImportRequestSchema>;
export type ImportRecord = z.infer<typeof importRecordSchema>;
export type AdminOverview = z.infer<typeof adminOverviewSchema>;
export type SignedUpload = z.infer<typeof signedUploadSchema>;
export type ImportOwner = { userId: string; importId: string };
export type AdminServices = {
  fetchSources: (input: {
    userId: string;
    assembly: boolean;
    press: boolean;
  }) => Promise<z.infer<typeof fetchSourcesResultSchema>>;
  generateToday: (
    userId: string,
  ) => Promise<z.infer<typeof generateTodayResultSchema>>;
  getUser: (token: string) => Promise<{ id: string } | null>;
  isAdmin: (userId: string) => Promise<boolean>;
  createImport: (
    input: ImportOwner & { request: CreateImportRequest },
  ) => Promise<ImportRecord>;
  getOverview: (userId: string) => Promise<AdminOverview>;
  queueImport: (input: ImportOwner) => Promise<boolean>;
  retryImport: (input: ImportOwner) => Promise<boolean>;
  signUpload: (path: string) => Promise<SignedUpload>;
};
export type AdminConfig = { allowedOrigins: string[] };
