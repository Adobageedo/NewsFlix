import { it, expect } from "vitest";
import { z } from "zod";
import {
  prepareDossier,
  checkOfficialRecords,
} from "../supabase/functions/_shared/pipeline";
import type { Store } from "../supabase/functions/_shared/contracts/types";
import { createFixture } from "./fixture";
it("runs a newly collected version through preparation, checks and publication", async () => {
  const { d, versions } = createFixture();
  const saved: unknown[] = [];
  let calls = 0;
  const store: Store = {
    async rpc({ name, args }) {
      switch (name) {
        case "candidate_versions":
          return versions.map((version) => ({
            ...version,
            url: "https://example.org",
            metadata: { measureRefs: ["m"] },
          }));
        case "candidate_votes":
        case "candidate_memberships":
          return [];
        case "reserve_ai":
          return true;
        case "save_revision":
          saved.push(args);
          return d.id;
        default:
          return null;
      }
    },
  };
  const result = await prepareDossier({
    store,
    model: {
      prepare: async () => {
        calls++;
        return { value: d, tokens: 40 };
      },
    },
    job: {
      id: "job",
      lease_token: "token",
      payload: { versionId: versions[0].id },
    },
    limits: { calls: 5, tokens: 100000, model: "fake-test-only" },
  });
  expect(result).toBe("published");
  expect(calls).toBe(1);
  const write = z
    .object({ p_checks: z.array(z.object({ pass: z.boolean() })) })
    .parse(saved[0]);
  expect(write.p_checks.every((check) => check.pass)).toBe(true);
});
it("holds an incomplete measure before invoking AI", async () => {
  const { versions } = createFixture();
  let calls = 0;
  const store: Store = {
    rpc: async ({ name }) =>
      name === "candidate_versions"
        ? versions.map((version) => ({
            ...version,
            url: "https://example.org",
            metadata: {},
          }))
        : [],
  };
  await expect(
    prepareDossier({
      store,
      model: {
        prepare: async () => {
          calls++;
          return { value: {}, tokens: 0 };
        },
      },
      job: {
        id: "job",
        lease_token: "token",
        payload: { versionId: versions[0].id },
      },
      limits: { calls: 5, tokens: 100000, model: "test" },
    }),
  ).rejects.toThrow("precise_measure");
  expect(calls).toBe(0);
});
it("a model cannot invent official counts", () => {
  const { d } = createFixture();
  d.relation.kind = "direct";
  d.vote = {
    number: "1",
    date: d.date,
    scope: "Ensemble du texte",
    meaning: "Vote de test uniquement.",
    legalEffect: "Aucun effet législatif dans un test.",
    officialUrl: "https://www.assemblee-nationale.fr/dyn/17/scrutins/1",
    totals: { for: 2, against: 0, abstain: 0, nonVoting: 0 },
    groups: [],
    corrections: [],
  };
  expect(checkOfficialRecords({ dossier: d, votes: [] })[0]?.pass).toBe(false);
});
it("rejects malformed RPC versions before model calls or publication writes", async () => {
  let calls = 0;
  const store: Store = { rpc: async () => [{ id: "source", content: 17 }] };
  await expect(
    prepareDossier({
      store,
      model: {
        prepare: async () => {
          calls++;
          return { value: {}, tokens: 0 };
        },
      },
      job: {
        id: "job",
        lease_token: "token",
        payload: { versionId: "source" },
      },
      limits: { calls: 5, tokens: 100000, model: "test" },
    }),
  ).rejects.toThrow();
  expect(calls).toBe(0);
});
