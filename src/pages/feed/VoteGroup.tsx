import { FormattedNumber, useIntl } from "react-intl";
import type { Dossier } from "../../../supabase/functions/_shared/domain";
import { Disclosure } from "../../components/ui/Disclosure";
import { Arguments } from "./Arguments";
import { votePositions } from "./constants";
type Group = NonNullable<Dossier["vote"]>["groups"][number];
function MemberDetails({
  group,
  member,
  dossierId,
}: {
  group: Group;
  member: Group["members"][number];
  dossierId: string;
}) {
  return (
    <Disclosure
      disclosureId={dossierId + member.id}
      title={`${member.name} : ${votePositions[member.vote]}`}
    >
      <p>
        Groupe au scrutin : {group.name}. Parti :{" "}
        {member.party ?? "non documenté"}.
      </p>
      <p>{member.position || "Position non documentée."}</p>
      <Arguments arguments={member.arguments} />
      <p>
        Vote personnel : {votePositions[member.vote]}. Groupe :{" "}
        <FormattedNumber value={group.for} /> pour,{" "}
        <FormattedNumber value={group.against} /> contre,{" "}
        <FormattedNumber value={group.abstain} /> abstentions.
      </p>
      <a href={member.source} target="_blank" rel="noreferrer">
        Vérifier le vote nominatif ↗
      </a>
    </Disclosure>
  );
}
/** A historical group breakdown and its individually documented members. */
export function VoteGroup({
  group,
  dossierId,
}: {
  group: Group;
  dossierId: string;
}) {
  const intl = useIntl();
  const total = group.for + group.against + group.abstain;
  return (
    <Disclosure
      disclosureId={dossierId + group.id}
      title={`${group.name} · ${intl.formatNumber(group.size)} membres à cette date`}
    >
      <p>
        <FormattedNumber value={group.for} /> pour ·{" "}
        <FormattedNumber value={group.against} /> contre ·{" "}
        <FormattedNumber value={group.abstain} /> abstentions
      </p>
      <div
        className="bar"
        aria-label={`Répartition sur ${intl.formatNumber(total)} votants, hors non-votants`}
      >
        {[group.for, group.against, group.abstain].map((count, index) => (
          <i
            key={index}
            style={{ width: `${total ? (count / total) * 100 : 0}%` }}
          />
        ))}
      </div>
      <small>
        Dénominateur : <FormattedNumber value={total} /> votants.{" "}
        <FormattedNumber value={group.nonVoting} /> non-votants recensés
        séparément.{" "}
        <FormattedNumber value={group.size - group.members.length} /> membres
        sans vote enregistré, absents du relevé officiel.
      </small>
      <Arguments arguments={group.arguments} />
      <h4>Les élus et leurs votes</h4>
      {group.members.map((member) => (
        <MemberDetails
          key={member.id}
          member={member}
          group={group}
          dossierId={dossierId}
        />
      ))}
    </Disclosure>
  );
}
