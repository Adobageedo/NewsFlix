import { FormattedDate, FormattedNumber } from "react-intl";
import type { AdminOverview } from "../../../supabase/functions/admin/types";
const metrics = [
  ["documents", "Documents enregistrés"],
  ["pressArticles", "Sources de presse"],
  ["scrutins", "Scrutins"],
  ["actors", "Élus"],
  ["groups", "Groupes"],
  ["publications", "Articles publiés"],
  ["queuedJobs", "Tâches en attente ou en cours"],
  ["heldJobs", "Tâches bloquées"],
] as const;
/** Live database counts, with an explicit unavailable state when the backend has not supplied them. */
export function DataSummary({
  inventory,
}: {
  inventory: AdminOverview["inventory"];
}) {
  return (
    <section className="admin-panel" aria-labelledby="data-summary-heading">
      <h2 id="data-summary-heading">Données présentes dans Supabase</h2>
      {!inventory ? (
        <p>
          Le bilan des données n’est pas encore disponible. Mettre à jour le
          backend pour utiliser les nouvelles commandes.
        </p>
      ) : (
        <>
          <dl className="admin-metrics">
            {metrics.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  <FormattedNumber value={inventory[key]} />
                </dd>
              </div>
            ))}
          </dl>
          <p>
            <FormattedNumber value={inventory.sourcesToday} /> sources
            éditoriales importées le{" "}
            <FormattedDate
              value={inventory.day}
              timeZone="Europe/Paris"
              dateStyle="long"
            />
            .
          </p>
          {!inventory.workerScheduled && (
            <p>
              Le traitement planifié n’est pas activé. Les nouvelles tâches
              resteront en attente jusqu’au démarrage du worker.
            </p>
          )}
        </>
      )}
    </section>
  );
}
