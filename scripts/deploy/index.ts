import { fileURLToPath } from "node:url";
import { createVercelCommand } from "./command.ts";
import { readLocalEnvironment } from "./environment.ts";
import { ensureProject } from "./project.ts";
import { deployProduction } from "./workflow.ts";
import { assertInstanceOf } from "../../supabase/functions/_shared/contracts/utils.ts";
const args = process.argv.slice(2);
const hasValidArguments =
  args[0] === "prod" &&
  args.length <= 2 &&
  (args[1] === undefined || args[1] === "--dry-run");
if (!hasValidArguments) {
  console.error("Usage : pnpm run deploy prod [--dry-run]");
  process.exitCode = 1;
} else {
  try {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const isDryRun = args.includes("--dry-run");
    const local = await readLocalEnvironment({ root, inherited: process.env });
    const run = createVercelCommand({
      root,
      environment: { ...process.env, VERCEL_TELEMETRY_DISABLED: "1" },
    });
    const project = await ensureProject({ root, run });
    await deployProduction({
      run,
      project,
      local,
      isDryRun,
      report: (message) => console.log(message),
    });
  } catch (error) {
    assertInstanceOf(error, Error);
    console.error(error.message);
    process.exitCode = 1;
  }
}
