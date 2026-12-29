import { describe, it, expect } from "vitest";
import {
  getCanonicalUrl,
  hashContent,
} from "../supabase/functions/_shared/domain";
import {
  parseFeed,
  parseScrutins,
  normalizeScrutin,
  fetchSource,
  normalizeActor,
} from "../supabase/functions/_shared/collectors";
import { zipSync, strToU8 } from "fflate";
describe("collectors", () => {
  it("normalizes tracking URLs and fingerprints versions", async () => {
    expect(getCanonicalUrl("https://example.org/a?utm_source=x&b=2#x")).toBe(
      "https://example.org/a?b=2",
    );
    expect(await hashContent("v1")).not.toBe(await hashContent("v2"));
  });
  it("reads RSS previews without fetching inaccessible articles", () => {
    expect(
      parseFeed(
        "<rss><channel><item><title>A</title><link>https://example.org/a</link><description>Aperçu</description></item></channel></rss>",
      )[0].content,
    ).toBe("Aperçu");
  });
  it("reads zipped official JSON as an archive", () => {
    const zip = zipSync({
      "json/VTANR.json": strToU8(
        JSON.stringify({
          scrutin: {
            uid: "VTANR",
            numero: "2107",
            legislature: "17",
            dateScrutin: "2025-05-27",
            titre: "Vote de test",
            syntheseVote: { decompte: { pour: 2, contre: 1, abstention: 0 } },
          },
        }),
      ),
    });
    const [s] = parseScrutins(zip);
    expect(normalizeScrutin(s).number).toBe("2107");
  });
  it("refuses arbitrary URLs and redirects before collection", async () => {
    await expect(
      fetchSource({
        url: "http://127.0.0.1/admin",
        allowedHosts: ["127.0.0.1"],
      }),
    ).rejects.toThrow("destination_not_allowed");
    await expect(
      fetchSource({ url: "https://evil.example/", allowedHosts: ["lcp.fr"] }),
    ).rejects.toThrow("destination_not_allowed");
  });
});

it("rejects malformed official counts before storing a vote", () => {
  expect(() =>
    normalizeScrutin({
      uid: "VTANR",
      numero: 1,
      legislature: 17,
      dateScrutin: "2025-01-01",
      titre: "Test",
      syntheseVote: {
        decompte: { pour: "incorrect", contre: 0, abstention: 0 },
      },
    }),
  ).toThrow();
});
it("keeps historically distinct mandates when normalizing an actor", () => {
  const actor = normalizeActor({
    uid: { "#text": "PA1" },
    etatCivil: { ident: { prenom: "Nom", nom: "Test" } },
    mandats: {
      mandat: [
        {
          uid: "M1",
          legislature: 17,
          dateDebut: "2024-07-01",
          dateFin: "2025-01-01",
          organes: { organeRef: "G1" },
        },
        {
          uid: "M2",
          legislature: 17,
          dateDebut: "2025-01-02",
          organes: { organeRef: ["G2"] },
        },
      ],
    },
  });
  expect(actor?.mandates.map((mandate) => mandate.organs)).toEqual([
    ["G1"],
    ["G2"],
  ]);
  expect(actor?.mandates[0]?.end).toBe("2025-01-01");
});

it("accepts the official plural abstentions field and null empty vote lists without inventing counts", () => {
  const raw = {
    uid: "VTANTEST",
    numero: "1",
    legislature: "17",
    dateScrutin: "2025-01-01",
    titre: "Scrutin synthétique",
    objet: { referenceLegislative: null },
    syntheseVote: { decompte: { pour: "1", contre: "0", abstentions: "0" } },
    ventilationVotes: {
      organe: {
        groupes: {
          groupe: {
            organeRef: "POTEST",
            nombreMembresGroupe: "1",
            vote: {
              decompteVoix: {
                pour: "1",
                contre: "0",
                abstention: "0",
                nonVotant: "0",
              },
              decompteNominatif: {
                pours: { votant: { acteurRef: "PATEST", mandatRef: "PMTEST" } },
                contres: null,
                abstentions: null,
                nonVotants: null,
              },
            },
          },
        },
      },
    },
  };
  const result = normalizeScrutin(raw);
  expect(result.text).toBeNull();
  expect(result.totals).toEqual({ for: 1, against: 0, abstain: 0 });
  expect(result.groups[0]?.members).toHaveLength(1);
  const withPluralGroupCounts = {
    ...raw,
    ventilationVotes: {
      organe: {
        groupes: {
          groupe: {
            ...raw.ventilationVotes.organe.groupes.groupe,
            vote: {
              ...raw.ventilationVotes.organe.groupes.groupe.vote,
              decompteVoix: {
                pour: "1",
                contre: "0",
                abstentions: "0",
                nonVotants: "0",
              },
            },
          },
        },
      },
    },
  };
  expect(normalizeScrutin(withPluralGroupCounts).groups[0]?.counts).toEqual({
    for: 1,
    against: 0,
    abstain: 0,
    nonVoting: 0,
  });
  expect(() =>
    normalizeScrutin({
      ...raw,
      syntheseVote: { decompte: { pour: 1, contre: 0 } },
    }),
  ).toThrow();
  expect(() =>
    normalizeScrutin({
      ...raw,
      syntheseVote: { decompte: { pour: 1, contre: 0, abstentions: null } },
    }),
  ).toThrow();
});
