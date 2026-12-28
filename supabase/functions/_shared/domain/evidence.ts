import type {
  Argument,
  Article,
  Check,
  Dossier,
  Evidence,
  EvidenceContext,
} from "./types.ts";
/** Checks the quote, attribution and current immutable version of a source passage. */
export function hasEvidence({
  evidence,
  versions,
  referenced,
}: EvidenceContext & { evidence: Evidence }) {
  const version = versions.find((version) => version.id === evidence.versionId);
  if (!referenced.has(evidence.versionId) || !version) return false;
  if (!version.current || version.access === "unavailable") return false;
  return (
    version.content.includes(evidence.quote) &&
    version.author === evidence.author
  );
}
function hasArgumentEvidence({
  argument,
  context,
}: {
  argument: Argument;
  context: EvidenceContext;
}) {
  if (!hasEvidence({ ...context, evidence: argument.evidence })) return false;
  if (argument.evidence.author !== argument.actor) return false;
  if (argument.scope !== "group") return true;
  if (!argument.collectiveEvidence) return false;
  return hasEvidence({ ...context, evidence: argument.collectiveEvidence });
}
function hasArticleEvidence({
  article,
  context,
}: {
  article: Article;
  context: EvidenceContext;
}) {
  if (!hasEvidence({ ...context, evidence: article.evidence })) return false;
  if (article.access === "unavailable") return false;
  const version = context.versions.find(
    (version) => version.id === article.evidence.versionId,
  );
  return article.access === version?.access;
}
function hasMeasureLink({
  dossier,
  context,
}: {
  dossier: Dossier;
  context: EvidenceContext;
}) {
  const { relation, vote } = dossier;
  if (relation.kind === "none") return vote === null;
  if (!vote || !relation.measureId || !relation.textId || !relation.textVersion)
    return false;
  return hasEvidence({ ...context, evidence: relation.evidence });
}
/** Returns source, attribution, narrative and measure-link publication checks. */
export function checkSourceEvidence({
  dossier,
  versions,
}: {
  dossier: Dossier;
  versions: EvidenceContext["versions"];
}): Check[] {
  const { articles, sources, vote } = dossier;
  const context = {
    versions,
    referenced: new Set(sources.map((source) => source.id)),
  };
  const args = [
    ...dossier.arguments,
    ...(vote?.groups.flatMap((group) => [
      ...group.arguments,
      ...group.members.flatMap((member) => member.arguments),
    ]) ?? []),
  ];
  const narrative = [
    dossier.title,
    dossier.intro,
    dossier.context,
    ...articles.map((article) => article.summary),
    ...args.flatMap((argument) =>
      [argument.position, argument.detail, argument.nuance].filter(Boolean),
    ),
  ];
  const origins = articles.map(
    (article) =>
      versions.find((version) => version.id === article.evidence.versionId)
        ?.origin,
  );
  const checks = [
    {
      code: "source_versions",
      pass:
        sources.length > 0 &&
        sources.every((source) =>
          versions.some(
            (version) =>
              version.id === source.id &&
              version.hash === source.hash &&
              version.current,
          ),
        ),
    },
    {
      code: "argument_evidence",
      pass: args.every((argument) =>
        hasArgumentEvidence({ argument, context }),
      ),
    },
    {
      code: "article_evidence",
      pass: articles.every((article) =>
        hasArticleEvidence({ article, context }),
      ),
    },
    { code: "independent_origins", pass: new Set(origins).size >= 2 },
    {
      code: "grounded_narrative",
      pass: narrative.every((text) =>
        versions.some(
          (version) =>
            context.referenced.has(version.id) &&
            version.content.includes(text),
        ),
      ),
    },
    {
      code: "intro_budget",
      pass:
        dossier.intro.trim().split(/\s+/).length <= 32 &&
        dossier.intro.length <= 190,
    },
    { code: "measure_link", pass: hasMeasureLink({ dossier, context }) },
  ];
  return checks.map((check) => ({ ...check, detail: check.code }));
}
