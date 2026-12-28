import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { it } from "vitest";

const run = promisify(execFile);

it("boots the emitted ESM admin handler under Node and returns a JSON auth error", async () => {
  const cache = join(process.cwd(), "node_modules/.cache");
  await mkdir(cache, { recursive: true });
  const output = await mkdtemp(join(cache, "admin-runtime-"));
  try {
    await run(process.execPath, [
      "node_modules/typescript/bin/tsc",
      "--project",
      "tests/runtime/tsconfig.json",
      "--outDir",
      output,
    ]);
    await run(process.execPath, [
      "tests/runtime/check-admin.ts",
      join(output, "api/admin.js"),
    ]);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
}, 20000);
