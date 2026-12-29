import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, expect, it, vi } from "vitest";
import {
  connectSourceAutomation,
  readSourceSettings,
} from "../scripts/sources/client";
import { deploySourceBackend } from "../scripts/sources/deploy";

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
    const settings = await readSourceSettings({ root, inherited });
    await connectSourceAutomation({ settings, verifyWorker: false });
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
    const settings = await readSourceSettings({
      root,
      inherited: {
        ...inherited,
        WORKER_TOKEN: "synthetic-worker-token-long-enough",
      },
    });
    await expect(
      connectSourceAutomation({
        settings,
        verifyWorker: true,
      }),
    ).rejects.toThrow("Worker non prêt");
    expect(remote).toHaveBeenCalledTimes(1);
    expect(remote.mock.calls[0]?.[1]?.body).toBe('{"action":"health"}');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("refuses a CLI project mismatch before running deployment commands", async () => {
  const root = await mkdtemp(join(tmpdir(), "prisme-source-target-"));
  try {
    await mkdir(join(root, "supabase/.temp"), { recursive: true });
    await writeFile(
      join(root, "supabase/.temp/project-ref"),
      "differentprojectref00\n",
    );
    await expect(
      deploySourceBackend({ root, projectRef: "abcdefghijklmnopqrst" }),
    ).rejects.toThrow("Le projet lié à la CLI ne correspond pas");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
