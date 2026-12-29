import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminServices } from "./types.ts";
import {
  fetchSourcesResultSchema,
  generateTodayResultSchema,
} from "./operationSchemas.ts";

/** Private queue operations returning validated acknowledgements for the authenticated administrator. */
export function createOperationServices(
  client: SupabaseClient,
): Pick<AdminServices, "fetchSources" | "generateToday"> {
  return {
    async fetchSources({ userId, assembly, press }) {
      const { data, error } = await client.rpc("admin_fetch_sources", {
        p_user_id: userId,
        p_assembly: assembly,
        p_press: press,
      });
      if (error) throw Error("collection_request_failed");
      const value: unknown = data;
      return fetchSourcesResultSchema.parse(value);
    },
    async generateToday(userId) {
      const { data, error } = await client.rpc("admin_generate_today", {
        p_user_id: userId,
      });
      if (error) throw Error("generation_request_failed");
      const value: unknown = data;
      return generateTodayResultSchema.parse(value);
    },
  };
}
