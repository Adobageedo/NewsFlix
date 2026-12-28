import { it, expect, vi } from "vitest";
import { ensureRootDirectory } from "../scripts/deploy/settings";
import type { RunCommand } from "../scripts/deploy/types";
const project = { projectId: "prj_fixture", orgId: "team_fixture" };
it("migrates only the retired Website directory with a minimal patch", async () => {
  const run = vi.fn<RunCommand>(async (command) =>
    command.args.includes("PATCH")
      ? { status: 0, stdout: "{}" }
      : { status: 0, stdout: '{"rootDirectory":"Website"}' },
  );
  await ensureRootDirectory({
    run,
    project,
    isDryRun: false,
    report: () => {},
  });
  expect(run.mock.calls[1]?.[0].input).toBe('{"rootDirectory":null}');
  expect(run.mock.calls[1]?.[0].args).toContain("PATCH");
});
it("does not alter another project directory or settings during a dry run", async () => {
  const run = vi.fn<RunCommand>(async () => ({
    status: 0,
    stdout: '{"rootDirectory":"Website"}',
  }));
  await ensureRootDirectory({ run, project, isDryRun: true, report: () => {} });
  expect(run).toHaveBeenCalledTimes(1);
  const other: RunCommand = async () => ({
    status: 0,
    stdout: '{"rootDirectory":"apps/other"}',
  });
  await expect(
    ensureRootDirectory({
      run: other,
      project,
      isDryRun: false,
      report: () => {},
    }),
  ).rejects.toThrow("autre Root Directory");
});
