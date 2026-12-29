import { Dossier } from "./schemas.ts";
import { checkSourceEvidence } from "./evidence.ts";
import { checkVote, hasOfficialFigures } from "./vote.ts";
import type { PublicationInput, PublicationResult } from "./types.ts";
/** Validates the dossier shape and returns every deterministic publication gate. */
export function validatePublication({
  raw,
  versions,
}: PublicationInput): PublicationResult {
  const result = Dossier.safeParse(raw);
  if (!result.success)
    return {
      dossier: null,
      checks: [{ code: "schema", pass: false, detail: result.error.message }],
    };
  const dossier = result.data;
  const checks = checkSourceEvidence({ dossier, versions });
  if (dossier.vote) {
    checks.push(...checkVote(dossier.vote));
    checks.push({
      code: "official_figures",
      pass: hasOfficialFigures({
        texts: [
          dossier.title,
          dossier.intro,
          dossier.context,
          ...dossier.articles.flatMap((article) => [
            article.angle,
            article.summary,
          ]),
        ],
        totals: dossier.vote.totals,
      }),
      detail: "Vote figures in the text match the official result",
    });
  }
  return { dossier, checks };
}
