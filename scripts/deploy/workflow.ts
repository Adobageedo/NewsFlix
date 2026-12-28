import { ensureRootDirectory } from "./settings.ts";
import { synchronizeEnvironment } from "./remote.ts";
import type {
  RunCommand,
  DeploymentProject,
  LocalEnvironment,
} from "./types.ts";
/** Synchronizes missing variables before promoting a production deployment. */
export async function deployProduction({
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
  await synchronizeEnvironment({ run, project, local, isDryRun, report });
  if (isDryRun) await ensureRootDirectory({ run, project, isDryRun, report });
  if (isDryRun) {
    report(
      "Simulation terminée : aucune variable distante modifiée, aucun déploiement.",
    );
    return;
  }
  await ensureRootDirectory({ run, project, isDryRun, report });
  const result = await run({
    args: ["deploy", "--prod", "--yes"],
    isInteractive: true,
  });
  if (result.status !== 0)
    throw Error("Le déploiement Vercel a échoué. Consultez les logs du CLI.");
}
