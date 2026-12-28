import type { Dossier } from "../../../supabase/functions/_shared/domain";
export type FeedState = {
  status: "loading" | "ready" | "error";
  items: Dossier[];
  cursor: string | null;
  hasMore: boolean;
};
