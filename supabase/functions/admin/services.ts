import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  adminOverviewSchema,
  importRecordSchema,
  signedUploadSchema,
} from "./schemas.ts";
import type { AdminServices } from "./types.ts";
import { createOperationServices } from "./operationServices.ts";

/** Verified Supabase operations returning only validated administrative contracts. */
export function createAdminServices({
  url,
  serviceRoleKey,
}: {
  url: string;
  serviceRoleKey: string;
}): AdminServices {
  const client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    ...createOperationServices(client),
    async getUser(token) {
      const { data, error } = await client.auth.getUser(token);
      if (error) {
        if (error.status !== undefined && error.status >= 500)
          throw Error("auth_service_unavailable");
        return null;
      }
      const parsed = z.object({ id: z.string().uuid() }).safeParse(data.user);
      if (!parsed.success) return null;
      return parsed.data;
    },
    async isAdmin(userId) {
      const { data, error } = await client.rpc("is_admin_user", {
        p_user_id: userId,
      });
      if (error) throw Error("admin_check_failed");
      const value: unknown = data;
      return z.boolean().parse(value);
    },
    async createImport({ userId, importId, request }) {
      const { filename, kind, format, size, sourceUrl, author, measureRefs } =
        request;
      const { data, error } = await client.rpc("create_import", {
        p_user_id: userId,
        p_import_id: importId,
        p_filename: filename,
        p_kind: kind,
        p_format: format,
        p_size: size,
        p_source_url: sourceUrl,
        p_author: author,
        p_measure_refs: measureRefs,
      });
      if (error) throw Error("import_creation_failed");
      const value: unknown = data;
      return importRecordSchema.parse(value);
    },
    async getOverview(userId) {
      const { data, error } = await client.rpc("admin_overview", {
        p_user_id: userId,
      });
      if (error) throw Error("overview_failed");
      const value: unknown = data;
      return adminOverviewSchema.parse(value);
    },
    async queueImport({ userId, importId }) {
      const { data, error } = await client.rpc("queue_import", {
        p_user_id: userId,
        p_import_id: importId,
      });
      if (error) throw Error("queue_failed");
      const value: unknown = data;
      return z.boolean().parse(value);
    },
    async retryImport({ userId, importId }) {
      const { data, error } = await client.rpc("retry_import", {
        p_user_id: userId,
        p_import_id: importId,
      });
      if (error) throw Error("retry_failed");
      const value: unknown = data;
      return z.boolean().parse(value);
    },
    async signUpload(path) {
      const { data, error } = await client.storage
        .from("prisme-imports")
        .createSignedUploadUrl(path, { upsert: false });
      if (error) throw Error("upload_signing_failed");
      const value: unknown = data;
      return signedUploadSchema.parse(value);
    },
  };
}
