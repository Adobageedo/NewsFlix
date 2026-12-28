import { it, expect, vi } from "vitest";
import { z } from "zod";
import { deployProduction } from "../scripts/deploy/workflow";
import type { RunCommand, CommandResult } from "../scripts/deploy/types";
const project = { projectId: "prj_fixture", orgId: "team_fixture" };
const publicValues = {
  VITE_SUPABASE_URL: "https://test.supabase.co",
  VITE_SUPABASE_ANON_KEY: "public-fixture",
};
const respond = (names: string[]): CommandResult => ({
  status: 0,
  stdout: JSON.stringify({
    envs: names.map((key) => ({ key, target: ["production"] })),
  }),
});
it("preserves existing values, sends missing secrets only over stdin and deploys last", async () => {
  const calls: Parameters<RunCommand>[0][] = [];
  const messages: string[] = [];
  const run: RunCommand = async (command) => {
    calls.push(command);
    if (command.args[1]?.startsWith("/v9/projects/"))
      return { status: 0, stdout: '{"rootDirectory":null}' };
    if (command.args[1]?.startsWith("/v9/projects/"))
      return { status: 0, stdout: '{"rootDirectory":null}' };
    if (command.args.includes("POST")) return { status: 0, stdout: "" };
    if (command.args[0] === "deploy") return { status: 0, stdout: "" };
    return respond(Object.keys(publicValues));
  };
  await deployProduction({
    run,
    project,
    local: { ...publicValues, ANTHROPIC_API_KEY: "sensitive\nmultiline" },
    isDryRun: false,
    report: (message) => messages.push(message),
  });
  const write = calls.find((call) => call.args.includes("POST"));
  expect(write?.args).not.toContain("sensitive\nmultiline");
  const payload: unknown = JSON.parse(write?.input ?? "null");
  expect(payload).toEqual({
    key: "ANTHROPIC_API_KEY",
    value: "sensitive\nmultiline",
    type: "encrypted",
    target: ["production"],
  });
  expect(messages.join("\n")).not.toContain("sensitive");
  expect(calls.at(-1)?.args).toEqual(["deploy", "--prod", "--yes"]);
  expect(calls.filter((call) => call.args.includes("POST"))).toHaveLength(1);
  expect(calls.flatMap((call) => call.args)).not.toContain("--force");
});
it("does not replace preview-only variables and existing production configuration", async () => {
  const calls: Parameters<RunCommand>[0][] = [];
  const run: RunCommand = async (command) => {
    calls.push(command);
    if (command.args[1]?.startsWith("/v9/projects/"))
      return { status: 0, stdout: '{"rootDirectory":null}' };
    if (command.args.includes("POST") || command.args[0] === "deploy")
      return { status: 0, stdout: "" };
    return {
      status: 0,
      stdout: JSON.stringify({
        envs: [
          { key: "VITE_SUPABASE_URL", target: ["production"] },
          { key: "VITE_SUPABASE_ANON_KEY", target: ["production"] },
          { key: "APP_MODE", target: ["preview"] },
        ],
      }),
    };
  };
  await deployProduction({
    run,
    project,
    local: {
      VITE_SUPABASE_URL: "http://localhost:54321",
      APP_MODE: "production",
    },
    isDryRun: false,
    report: () => {},
  });
  const write = calls.find((call) => call.args.includes("POST"));
  expect(
    z.object({ key: z.string() }).parse(JSON.parse(write?.input ?? "null")).key,
  ).toBe("APP_MODE");
});
it("handles a variable created concurrently without forcing an overwrite", async () => {
  let reads = 0;
  const run = vi.fn<RunCommand>(async (command) => {
    if (command.args[1]?.startsWith("/v9/projects/"))
      return { status: 0, stdout: '{"rootDirectory":null}' };
    if (command.args.includes("POST")) return { status: 1, stdout: "" };
    if (command.args[0] === "deploy") return { status: 0, stdout: "" };
    reads++;
    return respond([
      ...Object.keys(publicValues),
      ...(reads > 1 ? ["ANTHROPIC_API_KEY"] : []),
    ]);
  });
  await deployProduction({
    run,
    project,
    local: { ANTHROPIC_API_KEY: "local" },
    isDryRun: false,
    report: () => {},
  });
  expect(
    run.mock.calls.filter(([command]) => command.args.includes("POST")),
  ).toHaveLength(1);
  expect(reads).toBe(2);
});
it("a dry run lists candidates but never writes or deploys", async () => {
  const run = vi.fn<RunCommand>(async () => respond(Object.keys(publicValues)));
  await deployProduction({
    run,
    project,
    local: { ANTHROPIC_API_KEY: "local" },
    isDryRun: true,
    report: () => {},
  });
  expect(run).toHaveBeenCalledTimes(2);
  expect(
    run.mock.calls.every(
      ([command]) =>
        !command.args.includes("POST") &&
        !command.args.includes("PATCH") &&
        command.args[0] === "api",
    ),
  ).toBe(true);
});
it("stops on an upload error without printing values or deploying", async () => {
  const run = vi.fn<RunCommand>(async (command) =>
    command.args.includes("POST")
      ? { status: 1, stdout: "sensitive failure body" }
      : respond(Object.keys(publicValues)),
  );
  await expect(
    deployProduction({
      run,
      project,
      local: { ANTHROPIC_API_KEY: "secret-value" },
      isDryRun: false,
      report: () => {},
    }),
  ).rejects.toThrow("Impossible d’ajouter ANTHROPIC_API_KEY");
  expect(run.mock.calls.some(([command]) => command.args[0] === "deploy")).toBe(
    false,
  );
});
it("stops before uploading if public configuration is incomplete", async () => {
  const run = vi.fn<RunCommand>(async () => respond([]));
  await expect(
    deployProduction({
      run,
      project,
      local: { ANTHROPIC_API_KEY: "secret" },
      isDryRun: false,
      report: () => {},
    }),
  ).rejects.toThrow("Variables publiques manquantes");
  expect(run).toHaveBeenCalledTimes(1);
});
