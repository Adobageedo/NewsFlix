import { z } from "zod";
import type { DeploymentProject, RunCommand } from "./types.ts";
function getProjectArguments(project: DeploymentProject) {
  const args = [
    "api",
    `/v9/projects/${encodeURIComponent(project.projectId)}`,
    "--raw",
  ];
  if (project.orgId.startsWith("team_"))
    args.push("--query", `teamId=${project.orgId}`);
  return args;
}
/** Migrates only the retired Website root setting, preserving other Vercel project settings. */
export async function ensureRootDirectory({
  run,
  project,
  isDryRun,
  report,
}: {
  run: RunCommand;
  project: DeploymentProject;
  isDryRun: boolean;
  report: (message: string) => void;
}) {
  const args = getProjectArguments(project);
  const response = await run({ args });
  if (response.status !== 0)
    throw Error("Impossible de vérifier la Root Directory Vercel.");
  let raw: unknown;
  try {
    raw = JSON.parse(response.stdout);
  } catch {
    throw Error("Réponse de configuration Vercel invalide.");
  }
  const parsed = z
    .object({ rootDirectory: z.string().nullish() })
    .safeParse(raw);
  if (!parsed.success) throw Error("Root Directory Vercel invalide.");
  const directory = parsed.data.rootDirectory?.replace(/\/$/, "");
  if (!directory || directory === ".") return;
  if (directory !== "Website")
    throw Error(
      "Le projet Vercel utilise une autre Root Directory. Sélectionnez le projet Prisme à la racine du dépôt.",
    );
  if (isDryRun) {
    report("À migrer : Root Directory Website vers la racine du dépôt.");
    return;
  }
  const result = await run({
    args: [...args, "--method", "PATCH", "--input", "-"],
    input: JSON.stringify({ rootDirectory: null }),
  });
  if (result.status !== 0)
    throw Error("Impossible de migrer la Root Directory Vercel.");
  report("Root Directory Vercel migrée vers la racine du dépôt.");
}
