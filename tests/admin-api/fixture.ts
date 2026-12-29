import { vi } from "vitest";
import type {
  AdminServices,
  CreateImportRequest,
  ImportRecord,
} from "../../supabase/functions/admin/types";
export const userId = "11111111-1111-4111-8111-111111111111";
export const importId = "22222222-2222-4222-8222-222222222222";
export const record: ImportRecord = {
  id: importId,
  filename: "debats.txt",
  kind: "debate",
  format: "text",
  path: `manual/${importId}.txt`,
  source_url: "https://www.assemblee-nationale.fr/dyn/17/comptes-rendus/seance",
  origin_id: "33333333-3333-4333-8333-333333333333",
  author: "Auteur documenté",
  measure_refs: ["PIONANR_TEST"],
  status: "uploading",
  created_at: "2026-01-01T00:00:00Z",
  error: null,
};
export const createRequest: CreateImportRequest = {
  action: "create",
  filename: record.filename,
  kind: record.kind,
  format: record.format,
  size: 100,
  sourceUrl: record.source_url,
  author: record.author,
  measureRefs: record.measure_refs,
};
export const config = { allowedOrigins: ["https://prisme.example"] };
/** Test service doubles retaining the verified-operation boundary. */
export function createServices(): AdminServices {
  return {
    fetchSources: vi.fn(async () => ({
      selected: 2,
      queued: 2,
      busy: 0,
      assembly: 1,
      press: 1,
      workerScheduled: true,
    })),
    generateToday: vi.fn(async () => ({
      day: "2026-01-01",
      sourcesToday: 2,
      eligible: 1,
      queued: 1,
      existing: 0,
      remaining: 0,
      workerScheduled: true,
    })),
    getUser: vi.fn(async () => ({ id: userId })),
    isAdmin: vi.fn(async () => true),
    createImport: vi.fn(async () => record),
    getOverview: vi.fn(async () => ({ imports: [], jobs: [], pending: [] })),
    queueImport: vi.fn(async () => true),
    retryImport: vi.fn(async () => true),
    signUpload: vi.fn(async (path) => ({
      path,
      token: "scoped-upload-test-token",
    })),
  };
}
/** A browser request with explicit headers and JSON metadata. */
export function buildRequest({
  body,
  token = "user-session",
  origin = "https://prisme.example",
  method = "POST",
}: {
  body?: unknown;
  token?: string;
  origin?: string;
  method?: string;
}) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Origin: origin,
  });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return new Request("https://project.supabase.co/functions/v1/admin", {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
