import { afterEach, expect, it, vi } from "vitest";
import { strToU8, zipSync } from "fflate";
import { collectFeed } from "../supabase/functions/worker/jobs/collect";
import { fetchSourceResponse } from "../supabase/functions/_shared/collectors/fetch";
import type { RpcRequest } from "../supabase/functions/_shared/contracts/types";

const feed = {
  id: "11111111-1111-4111-8111-111111111111",
  url: "https://data.assemblee-nationale.fr/test.zip",
  origin_id: "22222222-2222-4222-8222-222222222222",
  format: "scrutins",
  access: "full",
  allowed_hosts: ["data.assemblee-nationale.fr"],
};
function makeContext({
  hash = null,
  etag = null,
}: { hash?: string | null; etag?: string | null } = {}) {
  return {
    store: {
      rpc: vi.fn(async ({ name }: RpcRequest): Promise<unknown> => {
        if (name === "feed_cache")
          return {
            enabled: true,
            url: feed.url,
            format: feed.format,
            etag,
            last_modified: null,
            hash,
          };
        return true;
      }),
    },
    storage: {
      upload: vi.fn(async () => {}),
      download: async () => new Uint8Array(),
    },
    model: { prepare: async () => ({ value: null, tokens: 0 }) },
    limits: { calls: 1, tokens: 100000, model: "synthetic" },
  };
}
afterEach(() => vi.unstubAllGlobals());

it("sends validators and records a 304 without uploading or scheduling another import", async () => {
  const remote = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      new Response(null, { status: 304, headers: { ETag: '"v1"' } }),
    );
  vi.stubGlobal("fetch", remote);
  const context = makeContext({ hash: "old", etag: '"v1"' });
  await collectFeed({ payload: feed, context });
  const headers = new Headers(remote.mock.calls[0]?.[1]?.headers);
  expect(headers.get("if-none-match")).toBe('"v1"');
  expect(context.storage.upload).not.toHaveBeenCalled();
  expect(
    context.store.rpc.mock.calls.some(
      ([request]) => request.name === "enqueue_job",
    ),
  ).toBe(false);
  expect(
    context.store.rpc.mock.calls.some(
      ([request]) => request.name === "record_feed_collection",
    ),
  ).toBe(true);
});

it("recognizes unchanged bytes when the publisher does not supply an ETag", async () => {
  const bytes = zipSync({ "one.json": strToU8('{"scrutin":{"uid":"TEST"}}') });
  const hash = Buffer.from(
    await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)),
  ).toString("hex");
  vi.stubGlobal(
    "fetch",
    vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(new Uint8Array(bytes))),
  );
  const context = makeContext({ hash });
  await collectFeed({ payload: feed, context });
  expect(context.storage.upload).not.toHaveBeenCalled();
  expect(
    context.store.rpc.mock.calls.some(
      ([request]) => request.name === "enqueue_job",
    ),
  ).toBe(false);
});

it("stores a changed archive and namespaces its resumable job by feed", async () => {
  const bytes = zipSync({ "one.json": strToU8('{"scrutin":{"uid":"TEST"}}') });
  vi.stubGlobal(
    "fetch",
    vi
      .fn<typeof fetch>()
      .mockImplementation(async () => new Response(new Uint8Array(bytes))),
  );
  const context = makeContext();
  await collectFeed({ payload: feed, context });
  await collectFeed({
    payload: { ...feed, id: "33333333-3333-4333-8333-333333333333" },
    context,
  });
  expect(context.storage.upload).toHaveBeenCalledTimes(2);
  const keys = context.store.rpc.mock.calls
    .filter(([request]) => request.name === "enqueue_job")
    .map(([request]) => request.args.p_key);
  expect(new Set(keys).size).toBe(2);
  expect(
    context.store.rpc.mock.calls.some(
      ([request]) =>
        request.name === "enqueue_job" &&
        JSON.stringify(request.args).includes('"cursor":{"file":0,"record":0}'),
    ),
  ).toBe(true);
});

it("rejects unrequested 304 responses, overlarge bodies and alternate HTTPS ports", async () => {
  const remote = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(null, { status: 304 }));
  vi.stubGlobal("fetch", remote);
  const input = { url: feed.url, allowedHosts: feed.allowed_hosts };
  await expect(fetchSourceResponse(input)).rejects.toThrow(
    "unexpected_not_modified",
  );
  remote.mockResolvedValue(new Response("1234"));
  await expect(fetchSourceResponse({ ...input, maxBytes: 3 })).rejects.toThrow(
    "source_too_large",
  );
  remote.mockClear();
  await expect(
    fetchSourceResponse({
      ...input,
      url: "https://data.assemblee-nationale.fr:8443/test",
    }),
  ).rejects.toThrow("destination_not_allowed");
  expect(remote).not.toHaveBeenCalled();
});
