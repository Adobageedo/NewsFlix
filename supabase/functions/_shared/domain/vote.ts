import type { Check, Group, Vote } from "./types.ts";
const countKeys = ["for", "against", "abstain", "nonVoting"] as const;
type Position = (typeof countKeys)[number];
/** Checks nominal votes against a group's counts; absent members are not listed by the source. */
export function hasNominalCounts({
  size,
  counts,
  positions,
}: {
  size: number;
  counts: Pick<Group, Position>;
  positions: Position[];
}) {
  if (positions.length > size) return false;
  return countKeys.every(
    (key) =>
      positions.filter((position) => position === key).length === counts[key],
  );
}
const figurePatterns = [
  /(\d{1,3}) voix contre (\d{1,3})/g,
  /(\d{1,3}) (?:voix |députés )?pour\W{1,3}(?:et )?(\d{1,3}) (?:voix |députés )?contre/g,
];
/** Rejects press figures that contradict the official result, even when quoted verbatim. */
export function hasOfficialFigures({
  texts,
  totals,
}: {
  texts: string[];
  totals: Vote["totals"];
}) {
  return texts.every((text) =>
    figurePatterns.every((pattern) =>
      [...text.matchAll(pattern)].every(
        ([, supporters, opponents]) =>
          Number(supporters) === totals.for &&
          Number(opponents) === totals.against,
      ),
    ),
  );
}
/** Returns consistency checks for aggregate and nominal votes. */
export function checkVote(vote: Vote): Check[] {
  const { groups, totals, officialUrl, scope, meaning, legalEffect } = vote;
  const checks = [
    {
      code: "official_reference",
      pass: /^https:\/\/www\.assemblee-nationale\.fr\/dyn\/\d+\/scrutins\/\d+$/.test(
        officialUrl,
      ),
    },
    {
      code: "group_totals",
      pass: countKeys.every(
        (key) =>
          groups.reduce((sum, group) => sum + group[key], 0) === totals[key],
      ),
    },
    {
      code: "individual_totals",
      pass: groups.every((group) =>
        hasNominalCounts({
          size: group.size,
          counts: group,
          positions: group.members.map((member) => member.vote),
        }),
      ),
    },
    {
      code: "historical_membership",
      pass: groups.every((group) =>
        group.members.every((member) => member.groupAtVote === group.id),
      ),
    },
    {
      code: "legislative_scope",
      pass: scope.length > 10 && meaning.length > 20 && legalEffect.length > 20,
    },
  ];
  return checks.map((check) => ({ ...check, detail: check.code }));
}
