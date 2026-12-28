import { validatePublicVariables } from "./validation.ts";
import { remoteEnvironmentSchema } from "./schemas.ts";
import type {
  DeploymentProject,
  LocalEnvironment,
  RunCommand,
} from "./types.ts";
import { requiredPublicNames } from "./constants.ts";
function getApiArguments(project: DeploymentProject) {
  const args = [
    "api",
    `/v10/projects/${encodeURIComponent(project.projectId)}/env`,
    "--raw",
  ];
  if (project.orgId.startsWith("team_"))
    args.push("--query", `teamId=${project.orgId}`);
  return args;
}
/** Lists production variable names, including shared variables, without decrypting values. */
export async function readProductionNames({
  run,
  project,
}: {
  run: RunCommand;
  project: DeploymentProject;
}) {
  const result = await run({
    args: [
      ...getApiArguments(project),
      "--query",
      "decrypt=false",
      "--query",
      "includeSharedEnvs=true",
    ],
  });
  if (result.status !== 0)
    throw Error(
      "Impossible de lire les variables Vercel. Aucun déploiement n’a été lancé.",
    );
  try {
    const raw: unknown = JSON.parse(result.stdout);
    const { envs } = remoteEnvironmentSchema.parse(raw);
    return new Set(
      envs
        .filter((variable) => variable.target.includes("production"))
        .map((variable) => variable.key),
    );
  } catch {
    throw Error(
      "Réponse Vercel invalide. Aucune valeur de variable n’a été affichée.",
    );
  }
}
/** Adds absent production variables without upserting or logging their values. */
export async function synchronizeEnvironment({
  run,
  project,
  local,
  isDryRun,
  report,
}: {
  run: RunCommand;
  project: DeploymentProject;
  local: LocalEnvironment;
  isDryRun: boolean;
  report: (message: string) => void;
}) {
  const existing = await readProductionNames({ run, project });
  const missing = requiredPublicNames.filter(
    (name) => !existing.has(name) && !local[name],
  );
  if (missing.length)
    throw Error(
      `Variables publiques manquantes : ${missing.join(", ")}. Configurez-les localement ou dans Vercel.`,
    );
  validatePublicVariables(
    Object.fromEntries(
      Object.entries(local).filter(([name]) => !existing.has(name)),
    ),
  );
  for (const [key, value] of Object.entries(local)) {
    if (existing.has(key)) {
      report(`Conservée : ${key}`);
      continue;
    }
    if (isDryRun) {
      report(`À ajouter : ${key}`);
      continue;
    }
    const body = JSON.stringify({
      key,
      value,
      type: "encrypted",
      target: ["production"],
    });
    const added = await run({
      args: [...getApiArguments(project), "--method", "POST", "--input", "-"],
      input: body,
    });
    if (added.status !== 0) {
      const current = await readProductionNames({ run, project });
      if (current.has(key)) {
        existing.add(key);
        report(`Conservée : ${key}`);
        continue;
      }
      throw Error(
        `Impossible d’ajouter ${key}. Les variables existantes ont été conservées.`,
      );
    }
    existing.add(key);
    report(`Ajoutée : ${key}`);
  }
}
