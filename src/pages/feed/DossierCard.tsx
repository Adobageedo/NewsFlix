import { FormattedDate, FormattedNumber } from "react-intl";
import type { ReactNode } from "react";
import type { Dossier } from "../../../supabase/functions/_shared/domain";
import { Disclosure } from "../../components/ui/Disclosure";
import { Intro } from "./Intro";
import { Illustration } from "./Illustration";
import { ArticleDetails } from "./ArticleDetails";
import { Arguments } from "./Arguments";
import { VoteDetails } from "./VoteDetails";
/** A dossier overview with progressively disclosed context and source evidence. */
export function DossierCard({
  dossier,
  provenance,
  footer,
}: {
  dossier: Dossier;
  provenance: ReactNode;
  footer: ReactNode;
}) {
  return (
    <article className="card" id={dossier.id}>
      <div className="eyebrow">
        <span>{dossier.category}</span>
        <time dateTime={dossier.date}>
          <FormattedDate
            value={dossier.date + "T12:00:00"}
            day="numeric"
            month="long"
            year="numeric"
          />
        </time>
      </div>
      <h2>{dossier.title}</h2>
      <Intro text={dossier.intro} />
      <Illustration kind={dossier.illustration} />
      <Disclosure
        disclosureId={dossier.id + "context"}
        title="Comprendre le sujet"
      >
        <h3>Les clés du dossier</h3>
        <p>{dossier.intro}</p>
        <p className="context">{dossier.context}</p>
        <h3>Les médias, leurs angles</h3>
        <ArticleDetails dossier={dossier} />
        <h3>Les arguments et leurs auteurs</h3>
        <Arguments arguments={dossier.arguments} />
        <VoteDetails dossier={dossier} />
        <h3>Traçabilité</h3>
        {provenance}
      </Disclosure>
      <footer className="card-footer">
        {footer}
        <span>Prisme ↗</span>
      </footer>
    </article>
  );
}
/** An exclusively published dossier with links to its immutable sources. */
export function PublishedDossier({ dossier }: { dossier: Dossier }) {
  return (
    <DossierCard
      dossier={dossier}
      provenance={
        <ul>
          {dossier.sources.map((source) => (
            <li key={source.id}>
              <a href={source.url}>Source originale</a> · version{" "}
              {source.id.slice(0, 8)}
            </li>
          ))}
        </ul>
      }
      footer={
        <>
          DOSSIER VIVANT · VERSION <FormattedNumber value={dossier.revision} />
        </>
      }
    />
  );
}
/** A clearly labeled local development reference, without a publication claim. */
export function ReferenceDossier({ dossier }: { dossier: Dossier }) {
  return (
    <DossierCard
      dossier={dossier}
      provenance={
        <p>Référence de développement, non publiée par le pipeline.</p>
      }
      footer="ARCHIVE DE TEST · SOURCES À VÉRIFIER"
    />
  );
}
