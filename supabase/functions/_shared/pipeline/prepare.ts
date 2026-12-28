import { z } from "zod";
import { hashContent, validatePublication } from "../domain.ts";
import { readCandidates, prepareExtraction } from "./candidates.ts";
import { checkOfficialRecords } from "./official.ts";
import type { PrepareInput } from "./types.ts";
/** Prepares, controls and atomically saves a dossier from current source versions. */
export async function prepareDossier({
  store,
  model,
  job,
  limits,
}: PrepareInput) {
  const { refs, candidates, votes, histories } = await readCandidates({
    store,
    job,
  });
  const raw = await prepareExtraction({
    store,
    model,
    limits,
    candidates,
    votes,
    refs,
  });
  const { dossier, checks } = validatePublication({
    raw,
    versions: candidates,
  });
  if (!dossier) throw Error("held:invalid_model_output");
  const stable = await hashContent(dossier.relation.measureId);
  dossier.id = `${stable.slice(0, 8)}-${stable.slice(8, 12)}-4${stable.slice(13, 16)}-8${stable.slice(17, 20)}-${stable.slice(20, 32)}`;
  const allowedIds = new Set(candidates.map((version) => version.id));
  checks.push({
    code: "bounded_sources",
    pass: dossier.sources.every((source) => allowedIds.has(source.id)),
    detail: "Only selected immutable versions",
  });
  checks.push(...checkOfficialRecords({ dossier, votes, histories }));
  checks.push({
    code: "measure_identity",
    pass:
      refs.includes(dossier.relation.measureId) &&
      candidates.every((version) =>
        version.metadata.measureRefs.includes(dossier.relation.measureId),
      ),
    detail: "Exact measure identifier on every selected source",
  });
  const revision = await store.rpc({
    name: "save_revision",
    args: {
      p_payload: dossier,
      p_checks: checks,
      p_versions: dossier.sources.map((source) => source.id),
      p_job: job.id,
      p_token: job.lease_token,
    },
  });
  if (revision === null) throw Error("held:revision_not_saved");
  z.string().uuid().parse(revision);
  return checks.every((check) => check.pass) ? "published" : "pending";
}
