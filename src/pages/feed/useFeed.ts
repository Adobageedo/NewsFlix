import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FeedState } from "./types";
import { fetchFeedPage } from "./utils";
/** A public feed preserving loaded dossiers when a later request fails. */
export function useFeed(client: SupabaseClient) {
  const [state, setState] = useState<FeedState>({
    status: "loading",
    items: [],
    cursor: null,
    hasMore: true,
  });
  const load = useCallback(
    async (before: string | null) => {
      setState((previous) => ({ ...previous, status: "loading" }));
      const result = await fetchFeedPage({ client, before }).catch(
        () => ({ status: "error" }) as const,
      );
      if (result.status === "error") {
        setState((previous) => ({ ...previous, status: "error" }));
        return;
      }
      const { rows } = result;
      setState((previous) => {
        const added = rows.map((row) => row.payload);
        const items = before ? [...previous.items, ...added] : added;
        return {
          status: "ready",
          items: items.filter(
            (dossier, index, all) =>
              all.findIndex((item) => item.id === dossier.id) === index,
          ),
          cursor: rows.at(-1)?.id ?? null,
          hasMore: rows.length === 10,
        };
      });
    },
    [client],
  );
  useEffect(() => {
    void load(null);
  }, [load]);
  return { state, load };
}
