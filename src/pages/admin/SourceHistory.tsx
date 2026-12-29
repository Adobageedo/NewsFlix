import { FormattedDate, FormattedNumber } from "react-intl";
import type { AdminOverview } from "../../../supabase/functions/admin/types";
import { Notice } from "../../components/ui/Notice";

/** Official source download outcomes, kept distinct from import and publication status. */
export function SourceHistory({
  sources = [],
}: {
  sources: AdminOverview["sources"];
}) {
  return (
    <section className="admin-panel">
      <h2>Collecte automatique des sources</h2>
      <p>
        Les archives téléchargées restent privées. Leur récupération ne signifie
        pas que les données ont été importées ou publiées.
      </p>
      {!sources.length && <p>Aucune source automatique configurée.</p>}
      <ul className="admin-history">
        {sources.map((source) => (
          <li key={source.url}>
            <a href={source.url} target="_blank" rel="noreferrer">
              {source.url}
            </a>
            <p>
              {source.enabled ? "Collecte activée" : "Collecte arrêtée"} ·
              Toutes les <FormattedNumber value={source.intervalSeconds / 60} />{" "}
              minutes
            </p>
            {source.lastSuccess ? (
              <p>
                Dernier téléchargement vérifié :{" "}
                <FormattedDate
                  value={source.lastSuccess}
                  dateStyle="medium"
                  timeStyle="short"
                />
                {source.bytes !== null && (
                  <>
                    {" "}
                    · <FormattedNumber value={source.bytes} /> octets
                  </>
                )}
                {source.fileCount !== null && (
                  <>
                    {" "}
                    · <FormattedNumber value={source.fileCount} /> fichiers
                  </>
                )}
              </p>
            ) : (
              <p>Premier téléchargement en attente.</p>
            )}
            {source.format === "official_archive" && (
              <p>Archive conservée ; extraction de ce format à compléter.</p>
            )}
            {source.error && <Notice variant="error">{source.error}</Notice>}
          </li>
        ))}
      </ul>
    </section>
  );
}
