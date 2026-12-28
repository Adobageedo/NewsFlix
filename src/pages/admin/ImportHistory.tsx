import { FormattedDate, FormattedNumber } from "react-intl";
import type { AdminOverview } from "../../../supabase/functions/admin/types";
import { Button } from "../../components/ui/Button";
import { importKinds, importStatuses } from "./constants";
/** Import outcomes, background jobs and publication blockers, limited to the latest hundred entries. */
export function ImportHistory({
  overview,
  onRetry,
  isBusy,
}: {
  overview: AdminOverview;
  onRetry: (importId: string) => void;
  isBusy: boolean;
}) {
  return (
    <>
      <section className="admin-panel">
        <h2>Imports récents</h2>
        <p>
          Les 100 derniers dépôts. « Importé » signifie que la source a été
          enregistrée, pas que le dossier a été publié.
        </p>
        {!overview.imports.length && <p>Aucun fichier déposé.</p>}
        <ul className="admin-history">
          {overview.imports.map((imported) => (
            <li key={imported.id}>
              <h3>{imported.filename}</h3>
              <p>
                {importKinds[imported.kind]} · {importStatuses[imported.status]}{" "}
                ·{" "}
                <FormattedDate
                  value={imported.created_at}
                  day="numeric"
                  month="long"
                  year="numeric"
                />
              </p>
              <a href={imported.source_url} target="_blank" rel="noreferrer">
                Source originale ↗
              </a>
              {imported.error && (
                <p className="admin-error">{imported.error}</p>
              )}
              {imported.status === "held" && (
                <Button disabled={isBusy} onClick={() => onRetry(imported.id)}>
                  Relancer cet import
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="admin-panel">
        <h2>Traitements et dossiers en attente</h2>
        {!overview.jobs.length && <p>Aucun traitement enregistré.</p>}
        <ul className="admin-history">
          {overview.jobs.map((job) => (
            <li key={job.id}>
              <strong>{job.kind}</strong> · {job.state} ·{" "}
              <FormattedNumber value={job.attempts} /> tentative(s)
              {job.error && <p>{job.error}</p>}
            </li>
          ))}
        </ul>
        {overview.pending.map((revision) => (
          <p key={revision.id}>
            Dossier en attente : {revision.reason ?? "Contrôles en cours"}
          </p>
        ))}
      </section>
    </>
  );
}
