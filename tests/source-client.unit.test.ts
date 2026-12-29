import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, expect, it, vi } from "vitest";
import { connectSourceAutomation } from "../scripts/sources/client";

const inherited = {
  SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "synthetic-server-key",
};
afterEach(() => vi.unstubAllGlobals());

it("keeps monitoring accessible when the worker or its token is unavailable", async () => {
  const root = await mkdtemp(join(tmpdir(), "prisme-source-client-"));
  const remote = vi.fn<typeof fetch>().mockRejectedValue(Error("unavailable"));
  vi.stubGlobal("fetch", remote);
  try {
    await connectSourceAutomation({ root, inherited, verifyWorker: false });
    expect(remote).not.toHaveBeenCalled();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("checks the worker version and token before any activation RPC", async () => {
  const root = await mkdtemp(join(tmpdir(), "prisme-source-client-"));
  const remote = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ state: "old_worker" }));
  vi.stubGlobal("fetch", remote);
  try {
    await expect(
      connectSourceAutomation({
        root,
        inherited: {
          ...inherited,
          WORKER_TOKEN: "synthetic-worker-token-long-enough",
        },
        verifyWorker: true,
      }),
    ).rejects.toThrow("Worker non prêt");
    expect(remote).toHaveBeenCalledTimes(1);
    expect(remote.mock.calls[0]?.[1]?.body).toBe('{"action":"health"}');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
