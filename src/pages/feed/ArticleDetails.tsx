import { FormattedDate } from "react-intl";
import type { Dossier } from "../../../supabase/functions/_shared/domain";
import { Disclosure } from "../../components/ui/Disclosure";
import { accessLevels, articleKinds } from "./constants";
/** Publication angles and summaries with the actual level of source access. */
export function ArticleDetails({ dossier }: { dossier: Dossier }) {
  return (
    <>
      {dossier.articles.map((article) => (
        <Disclosure
          key={article.id}
          disclosureId={dossier.id + article.id}
          title={`${article.media} · ${article.angle}`}
        >
          <small>
            <FormattedDate
              value={article.date + "T12:00:00"}
              day="numeric"
              month="long"
              year="numeric"
            />{" "}
            · {article.author ?? "Auteur non renseigné"} ·{" "}
            {articleKinds[article.kind]} · {accessLevels[article.access]}
          </small>
          <p>{article.summary}</p>
          {article.kind === "quoted_statement" && (
            <p>
              Rapporter cette déclaration ne signifie pas que le média la
              soutient.
            </p>
          )}
          <a href={article.url} target="_blank" rel="noreferrer">
            Lire la publication originale ↗
          </a>
        </Disclosure>
      ))}
    </>
  );
}
