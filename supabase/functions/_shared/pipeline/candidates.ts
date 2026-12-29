import { z } from "zod";
import {
  MembershipsSchema,
  PreparePayloadSchema,
  VersionsSchema,
  VotesSchema,
} from "../contracts/schemas.ts";
import type { SourceVersion, StoredVote } from "../contracts/types.ts";
import { hashContent } from "../domain.ts";
import type { PrepareInput } from "./types.ts";
// Conservative share of the request reserved for source text, next to the schema and the vote summary.
const maxSourceCharacters = 12000;
const referenceKinds = ["scrutin", "actor", "official"];
/** Distinguishes publications and debates from official reference records. */
export function isEditorialSource({ metadata }: SourceVersion) {
  return !metadata.kind || !referenceKinds.includes(metadata.kind);
}
function summarizeVote({ official, group_names }: StoredVote) {
  const { groups, title, date, stage, meaning, legalEffect, totals } = official;
  return {
    title,
    date,
    stage,
    meaning,
    legalEffect,
    totals,
    groups: groups.map(({ id }) => ({
      id,
      name: group_names[id],
    })),
  };
}
/** Reads only current candidate versions with a shared explicit measure reference. */
export async function readCandidates({
  store,
  job,
}: Pick<PrepareInput, "store" | "job">) {
  const payload = PreparePayloadSchema.parse(job.payload);
  const requestedRef =
    payload.measureRefs?.length === 1 ? payload.measureRefs[0] : undefined;
  const versions = VersionsSchema.parse(
    await store.rpc(
      requestedRef
        ? {
            name: "candidate_versions_for_measure",
            args: { p_version: payload.versionId, p_ref: requestedRef },
          }
        : {
            name: "candidate_versions",
            args: { p_version: payload.versionId },
          },
    ),
  );
  const anchor = versions.find((version) => version.id === payload.versionId);
  const availableRefs = anchor?.metadata.measureRefs ?? [];
  const refs = requestedRef
    ? availableRefs.filter((ref) => ref === requestedRef)
    : availableRefs;
  const candidates = versions
    .filter((version) => {
      if (!version.current) return false;
      if (version.id === anchor?.id || version.linked) return true;
      return version.metadata.measureRefs.some((ref) => refs.includes(ref));
    })
    .slice(0, 6);
  const origins = new Set(
    candidates.filter(isEditorialSource).map((version) => version.origin),
  );
  if (!anchor || !refs.length || origins.size < 2)
    throw Error("held:precise_measure_and_independent_sources_required");
  const votes = VotesSchema.parse(
    await store.rpc({ name: "candidate_votes", args: { p_refs: refs } }),
  );
  if (votes.length > 1) throw Error("held:ambiguous_official_vote");
  const vote = votes[0];
  const isVoteExpected = refs.some((ref) => ref.startsWith("VTANR"));
  if (!vote && isVoteExpected) throw Error("held:official_vote_not_imported");
  if (vote && !candidates.some((version) => version.id === vote.source_version))
    throw Error("held:official_vote_source_missing");
  const actorIds = votes.flatMap(({ official }) => [
    ...official.rectifications.map((member) => member.actorId),
    ...official.groups.flatMap((group) =>
      group.members.map((member) => member.actorId),
    ),
  ]);
  const histories = MembershipsSchema.parse(
    await store.rpc({
      name: "candidate_memberships",
      args: { p_actors: actorIds },
    }),
  );
  return { refs, candidates, votes, histories };
}
/** Reuses a versioned extraction or reserves a budget before invoking the model. */
export async function prepareExtraction({
  store,
  model,
  limits,
  candidates,
  votes,
  refs,
}: Omit<PrepareInput, "job"> & {
  candidates: SourceVersion[];
  votes: StoredVote[];
  refs: string[];
}): Promise<unknown> {
  const key = await hashContent(
    JSON.stringify({
      versions: candidates.map((version) => [version.id, version.hash]).sort(),
      model: limits.model,
      prompt: 4,
      refs: [...refs].sort(),
    }),
  );
  const cached = await store.rpc({ name: "ai_cached", args: { p_key: key } });
  if (cached !== null && cached !== undefined) return cached;
  const hasBudget = z.boolean().parse(
    await store.rpc({
      name: "reserve_ai",
      args: { p_limit: limits.calls, p_tokens: limits.tokens },
    }),
  );
  if (!hasBudget) throw Error("held:ai_budget_exhausted");
  const sources = candidates.filter(isEditorialSource);
  const result = await model.prepare({
    requestedMeasureRefs: refs,
    versions: sources.map((version) => ({
      ...version,
      content: version.content.slice(
        0,
        Math.floor(maxSourceCharacters / sources.length),
      ),
    })),
    officialVotes: votes.map(summarizeVote),
  });
  await store.rpc({
    name: "ai_cached",
    args: { p_key: key, p_output: result.value, p_tokens: result.tokens },
  });
  return result.value;
}
