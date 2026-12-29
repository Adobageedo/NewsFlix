import { readFileSync } from "node:fs";
import { normalizeScrutin } from "../supabase/functions/_shared/collectors.ts";
import type { Membership } from "../supabase/functions/_shared/contracts/types.ts";
export const scrutinIds = [
  "VTANR5L17V2107",
  "VTANR5L17V852",
  "VTANR5L17V4745",
  "VTANR5L16V3508",
] as const;
/** Reads an official open-data scrutiny, stripped only of seat and proxy details. */
export function readScrutin(id: (typeof scrutinIds)[number]): unknown {
  return JSON.parse(
    readFileSync(
      new URL(`./fixtures/scrutins/${id}.json`, import.meta.url),
      "utf8",
    ),
  );
}
/** Builds synthetic identities for the actors and groups named by a scrutiny. */
export function createHistories(raw: unknown): Membership[] {
  const vote = normalizeScrutin(raw);
  return vote.groups.flatMap((group) =>
    group.members.map((member) => ({
      actor_id: member.actorId,
      group_id: group.id,
      name: `Élu ${member.actorId}`,
      valid_from: "2022-06-22",
      valid_to: null,
    })),
  );
}
/** Names every group of a scrutiny, including groups without any recorded voter. */
export function createGroupNames(raw: unknown) {
  return Object.fromEntries(
    normalizeScrutin(raw).groups.map(({ id }) => [id, `Groupe ${id}`]),
  );
}
/** Builds an editorial draft whose passages all come from the given press text. */
export function createDraft({
  versionIds,
  text,
}: {
  versionIds: string[];
  text: string;
}) {
  return {
    category: "Test",
    date: "2025-01-01",
    title: text,
    intro: text,
    context: text,
    illustration: "care",
    arguments: [],
    articles: versionIds.map((versionId, index) => ({
      id: `article-${index}`,
      media: `Média ${index}`,
      date: "2025-01-01",
      author: null,
      kind: "reported_fact",
      access: "preview",
      angle: "Compte rendu du vote",
      summary: text,
      url: `https://example.org/${index}`,
      origin: `Média ${index}`,
      evidence: { versionId, quote: text, author: null },
    })),
  };
}
