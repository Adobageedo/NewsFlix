import { describe, it, expect } from "vitest";
import { validatePublication } from "../supabase/functions/_shared/domain";
import { createFixture } from "./fixture";
const failed = (d: unknown, v: ReturnType<typeof createFixture>["versions"]) =>
  validatePublication({ raw: d, versions: v })
    .checks.filter((c) => !c.pass)
    .map((c) => c.code);
describe("publication gates", () => {
  it("accepts a fully grounded synthetic dossier without inventing a vote", () => {
    const { d, versions } = createFixture();
    expect(failed(d, versions)).toEqual([]);
  });
  it("blocks unsupported narrative", () => {
    const { d, versions } = createFixture();
    d.intro = "Une affirmation sans source.";
    expect(failed(d, versions)).toContain("grounded_narrative");
  });
  it("rejects source correction", () => {
    const { d, versions } = createFixture();
    versions[0].current = false;
    expect(failed(d, versions)).toContain("source_versions");
  });
  it("blocks an argument without its quoted passage", () => {
    const { d, versions, evidence } = createFixture();
    d.arguments = [
      {
        actor: "Auteur 0",
        scope: "individual",
        position: "Contexte de test.",
        detail: "Contexte de test.",
        nuance: "",
        evidence: { ...evidence, quote: "Une citation fabriquée" },
      },
    ];
    expect(failed(d, versions)).toContain("argument_evidence");
  });
  it("does not attribute a journalist report to a politician", () => {
    const { d, versions, evidence } = createFixture();
    d.arguments = [
      {
        actor: "Élu",
        scope: "individual",
        position: "Contexte de test.",
        detail: "Contexte de test.",
        nuance: "",
        evidence,
      },
    ];
    expect(failed(d, versions)).toContain("argument_evidence");
  });
  it("requires collective evidence for group positions", () => {
    const { d, versions, evidence } = createFixture();
    d.arguments = [
      {
        actor: "Auteur 0",
        scope: "group",
        position: "Contexte de test.",
        detail: "Contexte de test.",
        nuance: "",
        evidence,
      },
    ];
    expect(failed(d, versions)).toContain("argument_evidence");
  });
  it("keeps preview access and prohibits full-text claims", () => {
    const { d, versions } = createFixture();
    versions[0].access = "preview";
    expect(failed(d, versions)).toContain("article_evidence");
    d.articles[0].access = "preview";
    expect(failed(d, versions)).not.toContain("article_evidence");
  });
  it("identifies syndicated copies as one origin", () => {
    const { d, versions } = createFixture();
    versions[1].origin = versions[0].origin;
    expect(failed(d, versions)).toContain("independent_origins");
  });
  it("requires precise links and coherent vote totals", () => {
    const { d, versions } = createFixture();
    d.vote = {
      number: "2107",
      date: d.date,
      scope: "Vote sur le texte complet",
      meaning: "Adoption de la proposition à cette étape.",
      legalEffect: "Cette étape ne signifie pas une entrée en vigueur.",
      officialUrl: "https://www.assemblee-nationale.fr/dyn/17/scrutins/2107",
      totals: { for: 2, against: 0, abstain: 1, nonVoting: 0 },
      groups: [],
      corrections: [],
    };
    expect(failed(d, versions)).toContain("group_totals");
    expect(failed(d, versions)).toContain("measure_link");
  });
  it("validates structure and the intro budget", () => {
    const { d, versions } = createFixture();
    d.intro = "mot ".repeat(34);
    expect(failed(d, versions)).toContain("intro_budget");
    expect(failed({}, versions)).toEqual(["schema"]);
  });
});
it("separates abstentions/non-voters and checks historical group assignment", () => {
  const { d, versions } = createFixture();
  d.relation.kind = "direct";
  const g = {
    id: "g",
    name: "Groupe de test",
    size: 2,
    nonAttached: false,
    for: 1,
    against: 0,
    abstain: 1,
    nonVoting: 0,
    arguments: [],
    members: [
      {
        id: "a",
        name: "A",
        groupAtVote: "g",
        party: null,
        vote: "for" as const,
        position: "",
        arguments: [],
        source: "https://example.org/a",
      },
      {
        id: "b",
        name: "B",
        groupAtVote: "g",
        party: null,
        vote: "abstain" as const,
        position: "",
        arguments: [],
        source: "https://example.org/b",
      },
    ],
  };
  d.vote = {
    number: "1",
    date: d.date,
    scope: "Vote sur l’ensemble du texte",
    meaning: "Adoption à cette étape du parcours parlementaire.",
    legalEffect: "Aucun effet législatif dans un test synthétique.",
    officialUrl: "https://www.assemblee-nationale.fr/dyn/17/scrutins/1",
    totals: { for: 1, against: 0, abstain: 1, nonVoting: 0 },
    groups: [g],
    corrections: [],
  };
  expect(failed(d, versions)).not.toContain("individual_totals");
  g.members[1].groupAtVote = "ancien-groupe";
  expect(failed(d, versions)).toContain("historical_membership");
  g.nonVoting = 1;
  expect(failed(d, versions)).toContain("group_totals");
  expect(failed(d, versions)).toContain("individual_totals");
});
