import { expect, it, vi } from "vitest";
import { z } from "zod";
import {
  readCandidates,
  prepareExtraction,
} from "../supabase/functions/_shared/pipeline/candidates";
import type { Store } from "../supabase/functions/_shared/contracts/types";
import { createFixture } from "./fixture";

const candidates = createFixture().versions.map((version) => ({
  ...version,
  linked: false,
  url: "https://example.org/source",
  metadata: { measureRefs: ["a", "b"] },
}));

it("keeps a requested measure within the anchor's actual references", async () => {
  const rpc = vi.fn<Store["rpc"]>(async ({ name }) =>
    name === "candidate_versions_for_measure" ? candidates : [],
  );
  const store = { rpc };
  const input = {
    store,
    job: {
      id: "job",
      lease_token: "lease",
      payload: { versionId: candidates[0]?.id, measureRefs: ["a"] },
    },
  };
  const result = await readCandidates(input);
  expect(result.refs).toEqual(["a"]);
  expect(rpc.mock.calls[0]?.[0]).toEqual({
    name: "candidate_versions_for_measure",
    args: { p_version: candidates[0]?.id, p_ref: "a" },
  });
  await expect(
    readCandidates({
      ...input,
      job: {
        ...input.job,
        payload: { versionId: candidates[0]?.id, measureRefs: ["unprovided"] },
      },
    }),
  ).rejects.toThrow("precise_measure");
});

it("separates cached model outputs by requested measure and reuses an identical request", async () => {
  const cache = new Map<string, unknown>();
  const store: Store = {
    rpc: async ({ name, args }) => {
      if (name === "reserve_ai") return true;
      if (name !== "ai_cached") throw Error("Unexpected RPC");
      const key = z.string().parse(args.p_key);
      if (args.p_output !== undefined) cache.set(key, args.p_output);
      return cache.get(key) ?? null;
    },
  };
  const model = {
    prepare: vi.fn(async () => ({ value: { synthetic: true }, tokens: 1 })),
  };
  const input = {
    store,
    model,
    limits: { calls: 10, tokens: 100000, model: "synthetic" },
    candidates,
    votes: [],
  };
  await prepareExtraction({ ...input, refs: ["a"] });
  await prepareExtraction({ ...input, refs: ["b"] });
  await prepareExtraction({ ...input, refs: ["a"] });
  expect(model.prepare).toHaveBeenCalledTimes(2);
  expect(model.prepare).toHaveBeenLastCalledWith(
    expect.objectContaining({ requestedMeasureRefs: ["b"] }),
  );
});
