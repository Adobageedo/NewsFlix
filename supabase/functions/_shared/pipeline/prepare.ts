import { z } from "zod";
import { DossierDraft, hashContent, validatePublication } from "../domain.ts";
import { assembleDossier } from "./assemble.ts";
import {
  isEditorialSource,
  prepareExtraction,
  readCandidates,
} from "./candidates.ts";
import { checkOfficialRecords } from "./official.ts";
import type { PrepareInput } from "./types.ts";
async function getDossierId(measureId: string) {
  const stable = await hashContent(measureId);
  return `${stable.slice(0, 8)}-${stable.slice(8, 12)}-4${stable.slice(13, 16)}-8${stable.slice(17, 20)}-${stable.slice(20, 32)}`;
}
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
  const extraction = await prepareExtraction({
    store,
    model,
    limits,
    candidates,
    votes,
    refs,
  });
  const draft = DossierDraft.safeParse(extraction);
  if (!draft.success) throw Error("held:invalid_model_output");
  const record = votes[0];
  const measureId = record?.official.id ?? draft.data.relation?.measureId ?? "";
  const publications = candidates.filter(isEditorialSource);
  const { dossier, checks } = validatePublication({
    raw: assembleDossier({
      id: await getDossierId(measureId),
      draft: draft.data,
      candidates,
      publications,
      record,
      histories,
    }),
    versions: candidates,
  });
  if (!dossier) throw Error("held:invalid_model_output");
  const publicationIds = new Set(publications.map((version) => version.id));
  checks.push({
    code: "bounded_sources",
    pass: dossier.articles.every((article) =>
      publicationIds.has(article.evidence.versionId),
    ),
    detail: "Articles only cite selected publications, never reference records",
  });
  checks.push(...checkOfficialRecords({ dossier, votes, histories }));
  checks.push({
    code: "measure_identity",
    pass:
      refs.includes(measureId) &&
      candidates.every(
        (version) =>
          version.linked || version.metadata.measureRefs.includes(measureId),
      ),
    detail:
      "Exact measure identifier on every source, except coverage linked to one of them",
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
