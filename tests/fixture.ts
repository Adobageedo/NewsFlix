import type { Dossier, Version } from "../supabase/functions/_shared/domain";
export const ids = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
] as const;
/** Builds a fully grounded synthetic dossier and immutable source versions. */
export function createFixture() {
  const text =
    "Titre de test. Contexte de test. Un argument synthétique vérifiable.";
  const versions: Version[] = ids.map((id, i) => ({
    id,
    hash: "hash" + i,
    content: text,
    author: "Auteur " + i,
    current: true,
    access: "full",
    origin: "Média " + i,
  }));
  const evidence = {
    versionId: ids[0],
    quote: "Un argument synthétique vérifiable.",
    author: "Auteur 0",
  };
  const d: Dossier = {
    id: ids[0],
    revision: 1,
    category: "Test",
    date: "2025-05-27",
    title: "Titre de test.",
    intro: "Contexte de test.",
    context: "Contexte de test.",
    illustration: "care",
    articles: ids.map((id, i) => ({
      id,
      media: "Média " + i,
      date: "2025-05-27",
      author: "Auteur " + i,
      kind: "reported_fact",
      access: "full",
      angle: "Angle de test",
      summary: "Contexte de test.",
      url: "https://example.org/" + i,
      origin: "Média " + i,
      evidence: { ...evidence, versionId: id, author: "Auteur " + i },
    })),
    arguments: [],
    relation: {
      kind: "none",
      chamber: "Assemblée nationale",
      legislature: 17,
      dossierId: "d",
      textId: "t",
      textVersion: "v",
      measureId: "m",
      stage: "Première lecture",
      justification: "Contexte de test.",
      evidence,
    },
    vote: null,
    sources: ids.map((id, i) => ({
      id,
      hash: "hash" + i,
      url: "https://example.org/" + i,
    })),
  };
  return { d, versions, evidence };
}
