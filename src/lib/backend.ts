import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
const publicConfigSchema = z.object({
  url: z.string().url(),
  publicKey: z.string().min(1),
  adminPath: z.literal("/api/admin").optional(),
});
export type BrowserBackend = {
  client: SupabaseClient;
  adminUrl: string;
  publicKey: string;
};
/** Creates the public client only when its required configuration is present. */
export function createBrowserBackend(input: unknown): BrowserBackend | null {
  const parsed = publicConfigSchema.safeParse(input);
  if (!parsed.success) return null;
  const { url, publicKey, adminPath } = parsed.data;
  return {
    client: createClient(url, publicKey),
    adminUrl: adminPath ?? `${url.replace(/\/$/, "")}/functions/v1/admin`,
    publicKey,
  };
}
