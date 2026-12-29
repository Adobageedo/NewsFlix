import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { HttpModel } from "../supabase/functions/_shared/ai";
import {
  extractMeasureRefs,
  normalizeScrutin,
  parseFeed,
} from "../supabase/functions/_shared/collectors";
import type { Store } from "../supabase/functions/_shared/contracts/types";
import { Dossier } from "../supabase/functions/_shared/domain";
import { prepareDossier } from "../supabase/functions/_shared/pipeline";
import {
  createDraft,
  createGroupNames,
  createHistories,
  readScrutin,
  scrutinIds,
} from "./votes-fixture";
afterEach(() => vi.unstubAllGlobals());
const versionIds = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
];
const scrutinVersion = "33333333-3333-4333-8333-333333333333";
const saveSchema = z.object({
  p_payload: Dossier,
  p_checks: z.array(z.object({ code: z.string(), pass: z.boolean() })),
});
async function prepareVote({
  id,
  text = "Les députés ont adopté le texte.",
  hasVote = true,
}: {
  id: (typeof scrutinIds)[number];
  text?: string;
  hasVote?: boolean;
}) {
  const raw = readScrutin(id);
  const official = normalizeScrutin(raw);
  const metadata = { measureRefs: [id], date: official.date };
  const press = versionIds.map((versionId, index) => ({
    id: versionId,
    hash: versionId,
    content: text.padEnd(20000, "."),
    author: null,
    current: true,
    access: "preview",
    origin: `Média ${index}`,
    url: `https://example.org/${index}`,
    metadata,
  }));
  const record = {
    ...press[0],
    id: scrutinVersion,
    content: JSON.stringify(raw),
    author: "Assemblée nationale",
    access: "full",
    origin: "Assemblée nationale",
    metadata: { ...metadata, kind: "scrutin" },
  };
  const bodies: string[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    bodies.push(z.string().parse(init.body));
    return Response.json({
      content: [
        {
          type: "text",
          text: JSON.stringify(createDraft({ versionIds, text })),
        },
      ],
      usage: { input_tokens: 1, output_tokens: 1 },
    });
  });
  const saved: unknown[] = [];
  const store: Store = {
    async rpc({ name, args }) {
      switch (name) {
        case "candidate_versions_for_measure":
          return [...press, record];
        case "candidate_votes":
          return hasVote
            ? [
                {
                  source_version: scrutinVersion,
                  official,
                  group_names: createGroupNames(raw),
                },
              ]
            : [];
        case "candidate_memberships":
          return createHistories(raw);
        case "reserve_ai":
          return true;
        case "save_revision":
          saved.push(args);
          return versionIds[0];
        default:
          return null;
      }
    },
  };
  const state = await prepareDossier({
    store,
    model: new HttpModel({
      provider: "anthropic",
      endpoint: "https://example.org/model",
      key: "synthetic",
      model: "synthetic",
    }),
    job: {
      id: "job",
      lease_token: "lease",
      payload: { versionId: versionIds[0], measureRefs: [id] },
    },
    limits: { calls: 1, tokens: 100000, model: "synthetic" },
  });
  const { p_payload: dossier, p_checks: checks } = saveSchema.parse(saved[0]);
  return {
    state,
    dossier,
    body: bodies[0] ?? "",
    failed: checks.filter((check) => !check.pass).map((check) => check.code),
  };
}
describe("official votes", () => {
  it.each([
    { id: "VTANR5L17V2107", totals: [305, 199, 57], stage: "première lecture" },
    { id: "VTANR5L17V852", totals: [231, 51, 7], stage: "deuxième lecture" },
    { id: "VTANR5L17V4745", totals: [105, 56, 4], stage: "première lecture" },
    { id: "VTANR5L16V3508", totals: [146, 0, 0], stage: "première lecture" },
  ] as const)("publishes $id with its official result", async (expected) => {
    const { state, dossier, failed, body } = await prepareVote(expected);
    expect(failed).toEqual([]);
    expect(state).toBe("published");
    const { vote, relation } = dossier;
    if (!vote) throw Error("Missing vote");
    const { for: supporters, against, abstain } = vote.totals;
    expect([supporters, against, abstain]).toEqual(expected.totals);
    expect(relation).toMatchObject({ kind: "direct", stage: expected.stage });
    expect(new TextEncoder().encode(body).length).toBeLessThan(26000);
    expect(body).not.toContain("acteurRef");
  });
  it("keeps the divided RN group and a rectification distinct from the result", async () => {
    const { dossier } = await prepareVote({ id: "VTANR5L17V2107" });
    const group = dossier.vote?.groups.find(({ id }) => id === "PO845401");
    expect(group).toMatchObject({
      size: 123,
      for: 19,
      against: 101,
      abstain: 3,
    });
    expect(dossier.vote?.corrections).toHaveLength(1);
  });
  it("holds a press figure that contradicts the official result", async () => {
    const { state, failed } = await prepareVote({
      id: "VTANR5L17V852",
      text: "Le texte est adopté (213 pour, 51 contre).",
    });
    expect(state).toBe("pending");
    expect(failed).toEqual(["official_figures"]);
  });
  it("waits for the official record instead of publishing without its vote", async () => {
    await expect(
      prepareVote({ id: "VTANR5L17V852", hasVote: false }),
    ).rejects.toThrow("held:official_vote_not_imported");
  });
});
describe("press links", () => {
  it("identifies votes from official pages only", () => {
    expect(
      extractMeasureRefs(
        'Logement <a href="https://www.assemblee-nationale.fr/dyn/17/scrutins/852">détail</a> https://example.org/dyn/17/scrutins/853',
      ),
    ).toEqual(["VTANR5L17V852"]);
  });
  it("keeps links as references and stores readable text from an escaped feed", () => {
    const [item] = parseFeed(
      "<rss><channel><item><title>L&#039;aide</title><link>https://example.org/a</link><description>&lt;p&gt;Vote&amp;nbsp;: &lt;a href=&quot;https://www.assemblee-nationale.fr/dyn/17/scrutins/2107&quot;&gt;ici&lt;/a&gt;&lt;/p&gt;</description></item></channel></rss>",
    );
    expect(item).toMatchObject({
      title: "L'aide",
      content: "Vote : ici",
      measureRefs: ["VTANR5L17V2107"],
    });
  });
});
