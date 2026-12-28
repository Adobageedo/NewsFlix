import type { SupabaseClient } from "@supabase/supabase-js";
import { feedPageSchema } from "./schemas";
/** Fetches a bounded public page and validates every publication before rendering. */
export async function fetchFeedPage({
  client,
  before,
}: {
  client: SupabaseClient;
  before: string | null;
}) {
  const { data, error } = await client.rpc("feed_page", {
    p_before: before,
    p_limit: 10,
  });
  if (error) return { status: "error" } as const;
  const raw: unknown = data;
  const parsed = feedPageSchema.safeParse(raw);
  if (!parsed.success) return { status: "error" } as const;
  return { status: "ready", rows: parsed.data } as const;
}
