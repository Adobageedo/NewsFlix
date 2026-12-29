import { useCallback, useEffect, useState } from "react";
import type { BrowserBackend } from "../../lib/backend";
import type { AdminOverview } from "../../../supabase/functions/admin/types";
import { requestAdmin } from "./api";
type OverviewState =
  | { status: "loading"; overview: AdminOverview | null }
  | { status: "ready"; overview: AdminOverview }
  | { status: "error"; overview: AdminOverview | null; message: string };
/** Loads authenticated import monitoring and refreshes it while work is queued. */
export function useAdminOverview({
  backend,
  accessToken,
}: {
  backend: BrowserBackend;
  accessToken: string;
}) {
  const [state, setState] = useState<OverviewState>({
    status: "loading",
    overview: null,
  });
  const refresh = useCallback(async () => {
    setState((previous) => ({
      status: "loading",
      overview: previous.overview,
    }));
    const result = await requestAdmin({
      backend,
      accessToken,
      request: { action: "overview" },
    });
    if (result.kind === "overview") {
      setState({ status: "ready", overview: result.overview });
      return;
    }
    const message =
      result.kind === "error"
        ? result.message
        : "Le suivi des imports est indisponible.";
    setState((previous) => ({
      status: "error",
      overview: previous.overview,
      message,
    }));
  }, [backend, accessToken]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (!state.overview?.inventory?.queuedJobs) return;
    const timer = setInterval(() => void refresh(), 15000);
    return () => clearInterval(timer);
  }, [refresh, state.overview?.inventory?.queuedJobs]);
  const retry = useCallback(
    async (importId: string) => {
      setState((previous) => ({
        status: "loading",
        overview: previous.overview,
      }));
      const result = await requestAdmin({
        backend,
        accessToken,
        request: { action: "retry", importId },
      });
      if (result.kind === "retried") {
        await refresh();
        return;
      }
      const message =
        result.kind === "error"
          ? result.message
          : "Cet import ne peut pas être relancé.";
      setState((previous) => ({
        status: "error",
        overview: previous.overview,
        message,
      }));
    },
    [backend, accessToken, refresh],
  );
  return { state, refresh, retry };
}
