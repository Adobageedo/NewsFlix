import type {
  Membership,
  SourceVersion,
  StoredVote,
} from "../contracts/types.ts";
import type { Argument, Dossier, DossierDraft, Vote } from "../domain/types.ts";
type Official = StoredVote["official"];
const dayMs = 86_400_000;
const maxNewsDelayDays = 7;
const undocumented = "Non renseigné par la source officielle";
const rectifiedPositions = {
  for: "voter pour",
  against: "voter contre",
  abstain: "s’abstenir",
  nonVoting: "ne pas prendre part au vote",
};
function getOfficialUrl({ legislature, number }: Official) {
  return `https://www.assemblee-nationale.fr/dyn/${legislature}/scrutins/${number}`;
}
function getMemberArguments({
  argumentsList,
  name,
}: {
  argumentsList: Argument[];
  name: string;
}) {
  return argumentsList.filter(
    (argument) => argument.scope === "individual" && argument.actor === name,
  );
}
/** Builds the displayed vote exclusively from imported official records. */
export function buildVote({
  record,
  histories,
  argumentsList,
}: {
  record: StoredVote;
  histories: Membership[];
  argumentsList: Argument[];
}): Vote {
  const { official, group_names } = record;
  const officialUrl = getOfficialUrl(official);
  const names = new Map(
    histories.map((history) => [history.actor_id, history.name]),
  );
  const groups = official.groups.map(({ id, size, counts, members }) => {
    const name = group_names[id];
    if (!name) throw Error("held:historical_group_missing");
    return {
      id,
      name,
      size,
      ...counts,
      nonAttached: /^non[- ]inscrits?$/i.test(name),
      arguments: argumentsList.filter(
        (argument) => argument.scope === "group" && argument.groupId === id,
      ),
      members: members.map((member) => {
        const memberName = names.get(member.actorId);
        if (!memberName) throw Error("held:historical_actor_missing");
        return {
          id: member.actorId,
          name: memberName,
          groupAtVote: member.groupId,
          party: null,
          vote: member.position,
          position: "",
          arguments: getMemberArguments({ argumentsList, name: memberName }),
          source: officialUrl,
        };
      }),
    };
  });
  return {
    number: official.number,
    date: official.date,
    scope: official.title,
    meaning: official.meaning,
    legalEffect: official.legalEffect,
    officialUrl,
    totals: {
      ...official.totals,
      nonVoting: groups.reduce((sum, group) => sum + group.nonVoting, 0),
    },
    groups,
    corrections: official.rectifications.map(({ actorId, position }) => {
      const name = names.get(actorId);
      if (!name) throw Error("held:historical_actor_missing");
      return {
        text: `${name} a déclaré avoir voulu ${rectifiedPositions[position]}.`,
        source: officialUrl,
      };
    }),
  };
}
function isNewsOfVote({
  version,
  official,
}: {
  version: SourceVersion;
  official: Official;
}) {
  const published = Date.parse(version.metadata.date ?? "");
  const delay = (published - Date.parse(official.date)) / dayMs;
  return delay >= 0 && delay <= maxNewsDelayDays;
}
function getOrigins(versions: SourceVersion[]) {
  return [...new Set(versions.map((version) => version.origin))].join(", ");
}
function getJustification({
  official,
  publications,
}: {
  official: Official;
  publications: SourceVersion[];
}) {
  const citing = publications.filter((version) => !version.linked);
  const linked = publications.filter((version) => version.linked);
  const base = `Publications renvoyant au scrutin officiel n° ${official.number} de la ${official.legislature}e législature : ${getOrigins(citing)}.`;
  if (!linked.length) return base;
  return `${base} Rapprochées par sujet et par date, sans renvoi direct au scrutin : ${getOrigins(linked)}.`;
}
/** Describes the measure from the official record cited by every selected publication. */
export function buildRelation({
  record,
  publications,
}: {
  record: StoredVote;
  publications: SourceVersion[];
}): Dossier["relation"] {
  const { official, source_version } = record;
  const isDirect = publications.some((version) =>
    isNewsOfVote({ version, official }),
  );
  return {
    kind: isDirect ? "direct" : "historical",
    chamber: "Assemblée nationale",
    legislature: official.legislature,
    dossierId: official.dossierRef ?? undocumented,
    textId: official.text ?? undocumented,
    textVersion: undocumented,
    measureId: official.id,
    stage: official.stage ?? undocumented,
    justification: getJustification({ official, publications }),
    evidence: {
      versionId: source_version,
      quote: `"uid":"${official.id}"`,
      author: "Assemblée nationale",
    },
  };
}
/** Completes the model's editorial draft with sources and records owned by the server. */
export function assembleDossier({
  id,
  draft,
  candidates,
  publications,
  record,
  histories,
}: {
  id: string;
  draft: DossierDraft;
  candidates: SourceVersion[];
  publications: SourceVersion[];
  record: StoredVote | undefined;
  histories: Membership[];
}) {
  // Linked coverage left out by the model is off topic: it must not appear as a source.
  const citedIds = new Set(
    [...draft.articles, ...draft.arguments].map(
      ({ evidence }) => evidence.versionId,
    ),
  );
  const isUsed = ({ id, linked }: SourceVersion) => !linked || citedIds.has(id);
  const vote = record
    ? buildVote({
        record,
        histories,
        argumentsList: draft.arguments,
      })
    : null;
  return {
    ...draft,
    id,
    revision: 1,
    date: record?.official.date ?? draft.date,
    relation: record
      ? buildRelation({ record, publications: publications.filter(isUsed) })
      : draft.relation,
    vote,
    sources: candidates.filter(isUsed).map((version) => ({
      id: version.id,
      hash: version.hash,
      url: version.url,
    })),
  };
}
