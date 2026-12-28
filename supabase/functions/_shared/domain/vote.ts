import type { Check, Vote } from "./types.ts";
const countKeys = ["for", "against", "abstain", "nonVoting"] as const;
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
      pass: groups.every(
        (group) =>
          group.members.length === group.size &&
          countKeys.every(
            (key) =>
              group.members.filter((member) => member.vote === key).length ===
              group[key],
          ),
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
