import { spawn } from "node:child_process";

function runSupabase({ root, args }: { root: string; args: string[] }) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn("supabase", args, { cwd: root, stdio: "inherit" });
    child.once("error", () =>
      reject(
        Error(
          "La CLI Supabase doit être installée et connectée sur cette machine.",
        ),
      ),
    );
    child.once("close", (code) => {
      if (code === 0) resolve();
      else
        reject(
          Error(
            `La commande supabase ${args.join(" ")} a échoué. L’activation des sources n’a pas été exécutée.`,
          ),
        );
    });
  });
}
/** Applies migrations and deploys both Edge functions through the existing authenticated CLI. */
export async function deploySourceBackend({ root }: { root: string }) {
  await runSupabase({ root, args: ["db", "push"] });
  for (const name of ["worker", "admin"])
    await runSupabase({
      root,
      args: [
        "functions",
        "deploy",
        name,
        "--use-api",
        "--import-map",
        "supabase/functions/deno.json",
      ],
    });
}
