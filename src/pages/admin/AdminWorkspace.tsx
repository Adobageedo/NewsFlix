import type { BrowserBackend } from "../../lib/backend";
import { Notice } from "../../components/ui/Notice";
import { Button } from "../../components/ui/Button";
import { useAdminOverview } from "./useAdminOverview";
import { UploadForm } from "./UploadForm";
import { ImportHistory } from "./ImportHistory";
import { SourceHistory } from "./SourceHistory";
import { AdminOperations } from "./AdminOperations";
import { DataSummary } from "./DataSummary";
/** The administrator-only source intake and import monitoring workspace. */
export function AdminWorkspace({
  backend,
  accessToken,
}: {
  backend: BrowserBackend;
  accessToken: string;
}) {
  const { state, refresh, retry } = useAdminOverview({ backend, accessToken });
  return (
    <>
      {state.status === "error" && (
        <Notice variant="error">{state.message}</Notice>
      )}
      {state.status === "loading" && <p role="status">Chargement du suivi…</p>}
      {state.overview && (
        <>
          <DataSummary inventory={state.overview.inventory} />
          <AdminOperations
            backend={backend}
            accessToken={accessToken}
            inventory={state.overview.inventory}
            onUpdated={refresh}
          />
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
