import { FormattedNumber } from "react-intl";
import type { Dossier } from "../../../supabase/functions/_shared/domain";
import { Disclosure } from "../../components/ui/Disclosure";
import { VoteGroup } from "./VoteGroup";
import { relationKinds } from "./constants";
function GroupDetails({ dossier }: { dossier: Dossier }) {
  const groups = dossier.vote?.groups ?? [];
  const ranked = groups
    .filter((group) => !group.nonAttached)
    .sort((a, b) => b.size - a.size || a.id.localeCompare(b.id));
  const first = ranked.slice(0, 3);
  const remaining = [
    ...ranked.slice(3),
    ...groups.filter((group) => group.nonAttached),
  ];
  return (
    <>
      <h4>Les trois groupes les plus nombreux</h4>
      <p className="muted">
        Classement par effectif à la date du scrutin, distinct des partis
        politiques. Les non-inscrits ne constituent pas une position collective.
      </p>
      {!first.length && (
        <p>Effectifs historiques et votes individuels non importés.</p>
      )}
      {first.map((group) => (
        <VoteGroup key={group.id} group={group} dossierId={dossier.id} />
      ))}
      {remaining.length > 0 && (
        <Disclosure
          disclosureId={dossier.id + "others"}
          title="Tous les autres groupes et non-inscrits"
        >
          {remaining.map((group) => (
            <VoteGroup key={group.id} group={group} dossierId={dossier.id} />
          ))}
        </Disclosure>
      )}
    </>
  );
}
/** The legislative relationship, official vote and historical group rankings. */
export function VoteDetails({ dossier }: { dossier: Dossier }) {
  const { vote, relation } = dossier;
  return (
    <>
      <h3>Ce que le vote signifie</h3>
      <p>
        <strong>{relationKinds[relation.kind]}</strong> · {relation.stage}
      </p>
      <p>{relation.justification}</p>
      {vote && (
        <>
          <p>{vote.meaning}</p>
          <p>{vote.legalEffect}</p>
          <div className="totals">
            <span>
              <b>
                <FormattedNumber value={vote.totals.for} />
              </b>{" "}
              pour
            </span>
            <span>
              <b>
                <FormattedNumber value={vote.totals.against} />
              </b>{" "}
              contre
            </span>
            <span>
              <b>
                <FormattedNumber value={vote.totals.abstain} />
              </b>{" "}
              abstentions
            </span>
          </div>
          <a href={vote.officialUrl} target="_blank" rel="noreferrer">
            Scrutin n° {vote.number} ·{" "}
            <FormattedNumber value={relation.legislature} />e législature ↗
          </a>
          <GroupDetails dossier={dossier} />
          {vote.corrections.map((correction, index) => (
            <p key={index}>
              Mise au point distincte du résultat : {correction.text}{" "}
              <a href={correction.source}>Source</a>
            </p>
          ))}
        </>
      )}
    </>
  );
}
