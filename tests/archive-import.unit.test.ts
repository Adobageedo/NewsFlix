import { it, expect, vi } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { processArchive } from "../supabase/functions/worker/jobs/archive";
import { importManualOfficial } from "../supabase/functions/worker/jobs/manualOfficial";
import type { RpcRequest } from "../supabase/functions/_shared/contracts/types";
const importId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const feed = {
  id: importId,
  url: "https://data.assemblee-nationale.fr/archive.zip",
  origin_id: "11111111-1111-4111-8111-111111111111",
  access: "full",
  allowed_hosts: ["data.assemblee-nationale.fr"],
  format: "official_json",
};
const createContext = (bytes: Uint8Array) => ({
  store: {
    rpc: vi.fn(async (request: RpcRequest): Promise<unknown> =>
      request.name === "complete_import"
        ? true
        : "11111111-1111-4111-8111-111111111111",
    ),
  },
  storage: { download: async () => bytes, upload: async () => {} },
  model: { prepare: async () => ({ value: null, tokens: 0 }) },
  limits: { calls: 1, tokens: 100000, model: "synthetic" },
});
it("keeps a ZIP import incomplete until its last durable batch", async () => {
  const files = Object.fromEntries(
    Array.from({ length: 21 }, (_, index) => [
      `${index}.json`,
      strToU8(
        JSON.stringify({ organe: { uid: `PO${index}`, codeType: "GP" } }),
      ),
    ]),
  );
  const context = createContext(zipSync(files));
  await processArchive({
    payload: {
      feed,
      path: "manual/source.zip",
      hash: "test",
      offset: 0,
      importId,
    },
    context,
  });
  expect(context.store.rpc).not.toHaveBeenCalledWith({
    name: "complete_import",
    args: { p_import_id: importId },
  });
  expect(
    context.store.rpc.mock.calls.some(
      ([request]) =>
        request.name === "enqueue_job" &&
        request.args.p_kind === "archive_batch",
    ),
  ).toBe(true);
  await processArchive({
    payload: {
      feed,
      path: "manual/source.zip",
      hash: "test",
      offset: 20,
      importId,
    },
    context,
  });
  expect(context.store.rpc).toHaveBeenCalledWith({
    name: "complete_import",
    args: { p_import_id: importId },
  });
});
it("holds an archive with no supported records rather than reporting an import", async () => {
  const context = createContext(
    zipSync({ "readme.txt": strToU8("No JSON records") }),
  );
  await expect(
    processArchive({
      payload: {
        feed,
        path: "manual/empty.zip",
        hash: "test",
        offset: 0,
        importId,
      },
      context,
    }),
  ).rejects.toThrow("empty_official_archive");
  expect(context.store.rpc).not.toHaveBeenCalled();
});
it("imports an official single JSON scrutiny through the same normalization as ZIP sources", async () => {
  const context = createContext(new Uint8Array());
  const source = {
    id: importId,
    kind: "scrutins",
    format: "json",
    path: "source.json",
    source_url: "https://www.assemblee-nationale.fr/dyn/17/scrutins/1",
    origin_id: feed.origin_id,
    author: null,
    measure_refs: [],
    status: "queued",
  } as const;
  const bytes = strToU8(
    JSON.stringify({
      scrutin: {
        uid: "VTANRTEST",
        numero: "1",
        legislature: "17",
        dateScrutin: "2025-01-01",
        titre: "Vote synthétique",
        syntheseVote: { decompte: { pour: 2, contre: 1, abstention: 0 } },
      },
    }),
  );
  await importManualOfficial({
    source: { ...source, measure_refs: [] },
    bytes,
    store: context.store,
  });
  expect(
    context.store.rpc.mock.calls.some(
      ([request]) => request.name === "store_vote",
    ),
  ).toBe(true);
});
