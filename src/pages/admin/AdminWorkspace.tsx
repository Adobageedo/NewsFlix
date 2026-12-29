import { useCallback, useEffect, useState } from "react";
import type { BrowserBackend } from "../../lib/backend";
import type { AdminOverview } from "../../../supabase/functions/admin/types";
import { Notice } from "../../components/ui/Notice";
import { Button } from "../../components/ui/Button";
import { requestAdmin } from "./api";
import { UploadForm } from "./UploadForm";
import { ImportHistory } from "./ImportHistory";
import { SourceHistory } from "./SourceHistory";
type OverviewState =
  | { status: "loading"; overview: AdminOverview | null }
  | { status: "ready"; overview: AdminOverview }
  | { status: "error"; overview: AdminOverview | null; message: string };
/** The administrator-only source intake and import monitoring workspace. */
export function AdminWorkspace({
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
  return (
    <>
      {state.status === "error" && (
        <Notice variant="error">{state.message}</Notice>
      )}
      {state.status === "loading" && <p role="status">Chargement du suivi…</p>}
      {state.overview && (
        <>
          <SourceHistory sources={state.overview.sources} />
          <UploadForm
            backend={backend}
            accessToken={accessToken}
            onQueued={() => void refresh()}
          />
          <div className="admin-actions">
            <Button
              disabled={state.status === "loading"}
              onClick={() => void refresh()}
            >
              Actualiser le suivi
            </Button>
          </div>
          <ImportHistory
            overview={state.overview}
            onRetry={(importId) => void retry(importId)}
            isBusy={state.status === "loading"}
          />
        </>
      )}
      {state.status === "error" && !state.overview && (
        <Button onClick={() => void refresh()}>Réessayer l’accès admin</Button>
      )}
    </>
  );
}
