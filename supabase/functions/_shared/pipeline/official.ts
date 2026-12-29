import type { Check, Dossier, Group, Vote } from "../domain/types.ts";
import type { StoredVote, Membership } from "../contracts/types.ts";
const countKeys = ["for", "against", "abstain", "nonVoting"] as const;
function hasGroupMatch({
  group,
  official,
}: {
  group: Group;
  official: StoredVote["official"];
}) {
  const imported = official.groups.find((imported) => imported.id === group.id);
  if (!imported || imported.size !== group.size) return false;
  if (!countKeys.every((key) => imported.counts[key] === group[key]))
    return false;
  if (group.members.length !== imported.members.length) return false;
  return group.members.every((member) =>
    imported.members.some(
      (importedMember) =>
        importedMember.actorId === member.id &&
        importedMember.position === member.vote,
    ),
  );
}
function hasOfficialNumbers({
  vote,
  official,
}: {
  vote: Vote;
  official: StoredVote["official"] | undefined;
}) {
  if (!official || official.date !== vote.date) return false;
  if (
    !(["for", "against", "abstain"] as const).every(
      (key) => official.totals[key] === vote.totals[key],
    )
  )
    return false;
  if (vote.groups.length !== official.groups.length) return false;
  return vote.groups.every((group) => hasGroupMatch({ group, official }));
}
function hasHistoricalRecords({
  vote,
  histories,
}: {
  vote: Vote;
  histories: Membership[];
}) {
  return vote.groups.every((group) =>
    group.members.every((member) =>
      histories.some((history) => {
        if (
          history.actor_id !== member.id ||
          history.group_id !== group.id ||
          history.name !== member.name
        )
          return false;
        if (history.valid_from > vote.date) return false;
        return !history.valid_to || history.valid_to >= vote.date;
      }),
    ),
  );
}
function hasOfficialScope({
  vote,
  official,
}: {
  vote: Vote;
  official: StoredVote["official"] | undefined;
}) {
  if (!official) return false;
  if (vote.scope !== official.title || vote.meaning !== official.meaning)
    return false;
  return (
    vote.legalEffect === official.legalEffect &&
    vote.corrections.length === official.rectifications.length
  );
}
/** Compares dossier votes and dated identities against imported official records. */
export function checkOfficialRecords({
  dossier,
  votes,
  histories = [],
}: {
  dossier: Dossier;
  votes: StoredVote[];
  histories?: Membership[];
}): Check[] {
  const { vote, relation } = dossier;
  if (!vote)
    return [
      {
        code: "official_numbers",
        pass: relation.kind === "none",
        detail: "No vote asserted",
      },
    ];
  const official = votes.find(
    (record) =>
      record.official.number === vote.number &&
      record.official.legislature === relation.legislature,
  )?.official;
  const hasMatchingNumbers = hasOfficialNumbers({ vote, official });
  return [
    {
      code: "official_numbers",
      pass: hasMatchingNumbers,
      detail: hasMatchingNumbers
        ? "Matches imported official record"
        : "Official vote, identities or totals missing/mismatched",
    },
    {
      code: "historical_records",
      pass: Boolean(official) && hasHistoricalRecords({ vote, histories }),
      detail:
        "Actor identity and group membership must be documented at the vote date",
    },
    {
      code: "official_scope",
      pass: hasOfficialScope({ vote, official }),
      detail:
        "Scope, effect and distinct rectifications match the normalized official record",
    },
  ];
}
