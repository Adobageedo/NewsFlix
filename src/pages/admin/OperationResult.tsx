import { FormattedDate, FormattedNumber } from "react-intl";
import type { AdminResponse } from "../../../supabase/functions/admin/types";
import { Notice } from "../../components/ui/Notice";
/** Collection and generation acknowledgements distinguish queued work from published articles. */
export function OperationResult({
  response,
}: {
  response: AdminResponse | null;
}) {
  if (!response) return null;
  if (response.kind === "error")
    return <Notice variant="error">{response.message}</Notice>;
  if (response.kind === "fetch_requested")
    return (
      <>
        <Notice variant="success">
          <FormattedNumber value={response.result.queued} /> collectes ajoutées
          ; <FormattedNumber value={response.result.busy} /> déjà en cours. Les
          téléchargements et imports sont suivis ci-dessous.
        </Notice>
        {!response.result.workerScheduled && (
          <Notice variant="error">
            Le worker doit être démarré pour exécuter les tâches en attente.
          </Notice>
        )}
      </>
    );
  if (response.kind === "generation_requested")
    return (
      <>
        <Notice variant="success">
          Génération du{" "}
          <FormattedDate
            value={response.result.day}
            timeZone="Europe/Paris"
            dateStyle="long"
          />{" "}
          : <FormattedNumber value={response.result.queued} /> tâches ajoutées,{" "}
          <FormattedNumber value={response.result.existing} /> demandes déjà
          prises en charge.
        </Notice>
        {response.result.eligible === 0 && (
          <p>
            Aucune mesure éligible : il faut une référence législative précise
            et des sources de plusieurs origines indépendantes.
          </p>
        )}
        {response.result.remaining > 0 && (
          <p>
            <FormattedNumber value={response.result.remaining} /> mesures
            restent à mettre en file. Relancer la commande pour le lot suivant.
          </p>
        )}
        {!response.result.workerScheduled && (
          <Notice variant="error">
            Le worker doit être démarré pour exécuter les tâches en attente.
          </Notice>
        )}
      </>
    );
  return null;
}
