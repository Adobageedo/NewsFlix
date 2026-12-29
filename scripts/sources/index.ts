import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  defaultOfficialManifest,
  officialManifestSchema,
} from "../../supabase/functions/_shared/collectors/sources.ts";
import { assertInstanceOf } from "../../supabase/functions/_shared/contracts/utils.ts";
import { checkOfficialSources } from "./check.ts";
import { connectSourceAutomation, readSourceSettings } from "./client.ts";
import { deploySourceBackend } from "./deploy.ts";
import { dataInventorySchema } from "../../supabase/functions/admin/operationSchemas.ts";

const args = z
  .tuple([z.enum(["check", "enable", "setup", "status", "inventory"])])
  .rest(z.string())
  .safeParse(process.argv.slice(2));
try {
  if (
    !args.success ||
    (args.data.length !== 1 &&
      (args.data.length !== 3 || args.data[1] !== "--manifest"))
  )
    throw Error(
      "Usage : pnpm run sources check|enable|setup|status|inventory [--manifest chemin.json]",
    );
  const [action, , manifestPath] = args.data;
  const manifest = manifestPath
    ? officialManifestSchema.parse(
        JSON.parse(await readFile(manifestPath, "utf8")),
      )
    : defaultOfficialManifest;
  if (action !== "status" && action !== "inventory") {
    const checks = await checkOfficialSources({
      sources: manifest.sources,
      report: console.log,
    });
    if (process.env.GITHUB_ACTIONS === "true")
      for (const check of checks)
        console.log(
          `::notice::${JSON.stringify({ source: check.source.url, ...check.result })}`,
        );
  }
  if (action === "check") {
    console.log("Sources vérifiées. Aucune écriture distante ni activation.");
  } else {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const settings = await readSourceSettings({ root, inherited: process.env });
    if (action === "setup") {
      if (settings.token.length < 32)
        throw Error(
          "Configurer WORKER_TOKEN (32 caractères minimum) avant le déploiement.",
        );
      await deploySourceBackend({
        root,
        projectRef: new URL(settings.url).hostname.slice(0, 20),
      });
    }
    const { client, workerUrl, token } = await connectSourceAutomation({
      settings,
      verifyWorker: action === "enable" || action === "setup",
    });
    if (action === "enable" || action === "setup") {
      const { error } = await client.rpc("enable_official_automation", {
        p_sources: manifest.sources,
        p_worker_url: workerUrl,
        p_worker_token: token,
      });
      if (error)
        throw Error(
          "Activation refusée. Vérifier les migrations, pg_cron, pg_net, Vault et la clé service_role. Aucune configuration partielle n’a été conservée.",
        );
      console.log(
        "Collecte planifiée et premiers téléchargements mis en file. Le téléchargement ne vaut pas publication.",
      );
    }
    const { data, error } = await client.rpc(
      action === "inventory" ? "data_inventory" : "official_source_status",
      {},
    );
    if (error)
      throw Error(
        "Suivi indisponible : vérifier les migrations et la clé serveur.",
      );
    const raw: unknown = data;
    console.log(
      JSON.stringify(
        action === "inventory"
          ? dataInventorySchema.parse(raw)
          : z
              .array(
                z
                  .object({ url: z.string().url(), enabled: z.boolean() })
                  .passthrough(),
              )
              .parse(raw),
        null,
        2,
      ),
    );
  }
} catch (error) {
  assertInstanceOf(error, Error);
  if (process.env.GITHUB_ACTIONS === "true")
    console.error(
      `::error::${error.message.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`,
    );
  console.error(
    error instanceof z.ZodError
      ? "Le manifeste ne respecte pas le format des sources officielles."
      : error.message,
  );
  process.exitCode = 1;
}
