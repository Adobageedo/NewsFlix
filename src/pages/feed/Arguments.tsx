import type { Dossier } from "../../../supabase/functions/_shared/domain";
/** Documented arguments with explicit scope, attribution and supporting passages. */
export function Arguments({
  arguments: argumentsList,
}: {
  arguments: Dossier["arguments"];
}) {
  if (!argumentsList.length)
    return (
      <p className="muted">
        Aucun argument documenté disponible. Le vote seul ne permet pas de
        déduire une motivation.
      </p>
    );
  return (
    <>
      {argumentsList.map((argument, index) => (
        <div className="argument" key={index}>
          <strong>
            {argument.actor} ·{" "}
            {argument.scope === "group"
              ? "Position collective documentée"
              : "Position individuelle"}
          </strong>
          <p>{argument.position}</p>
          <p>{argument.detail}</p>
          {argument.nuance && <p>Réserves : {argument.nuance}</p>}
          <blockquote>{argument.evidence.quote}</blockquote>
          <small>Attribution : {argument.evidence.author}</small>
        </div>
      ))}
    </>
  );
}
