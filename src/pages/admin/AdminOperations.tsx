import { useCallback, useRef, useState } from "react";
import type { BrowserBackend } from "../../lib/backend";
import type {
  AdminOverview,
  AdminRequest,
  AdminResponse,
} from "../../../supabase/functions/admin/types";
import { Button } from "../../components/ui/Button";
import { requestAdmin } from "./api";
import { FetchDialog } from "./FetchDialog";
import { OperationResult } from "./OperationResult";
type OperationRequest = Extract<
  AdminRequest,
  { action: "fetch_sources" | "generate_today" }
>;
/** Administrator commands enqueue selected collections and today's eligible editorial tasks. */
export function AdminOperations({
  backend,
  accessToken,
  inventory,
  onUpdated,
}: {
  backend: BrowserBackend;
  accessToken: string;
  inventory: AdminOverview["inventory"];
  onUpdated: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{
    action: OperationRequest["action"];
    response: AdminResponse;
  } | null>(null);
  const run = useCallback(
    async (request: OperationRequest) => {
      setBusy(true);
      setOutcome(null);
      const response = await requestAdmin({ backend, accessToken, request });
      setOutcome({ action: request.action, response });
      setBusy(false);
      if (response.kind === "fetch_requested") dialogRef.current?.close();
      if (response.kind !== "error") await onUpdated();
    },
    [backend, accessToken, onUpdated],
  );
  const fetchError =
    outcome?.action === "fetch_sources" && outcome.response.kind === "error"
      ? outcome.response.message
      : null;
  return (
    <section className="admin-panel" aria-labelledby="operations-heading">
      <h2 id="operations-heading">Collecte et génération</h2>
      <div className="admin-actions">
        <Button
          variant="solid"
          disabled={busy || !inventory}
          onClick={() => {
            setOutcome(null);
            dialogRef.current?.showModal();
          }}
        >
          Fetch · Forcer une actualisation
        </Button>
        <Button
          disabled={busy || !inventory}
          onClick={() => void run({ action: "generate_today" })}
        >
          Générer les articles du jour
        </Button>
      </div>
      <p>
        La génération utilise les sources importées aujourd’hui, à l’heure de
        Paris. L’IA prépare un dossier sourcé ; les citations, votes,
        appartenances et références sont contrôlés avant publication. Les
        dossiers incomplets restent en attente.
      </p>
      {outcome && !fetchError && (
        <OperationResult response={outcome.response} />
      )}
      {inventory && (
        <FetchDialog
          dialogRef={dialogRef}
          inventory={inventory}
          busy={busy}
          error={fetchError}
          onFetch={(selection) =>
            run({ action: "fetch_sources", ...selection })
          }
        />
      )}
    </section>
  );
}
