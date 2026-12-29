import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readLocalEnvironment } from "../deploy/environment.ts";
import type { WorkerDatabase } from "../../supabase/functions/worker/types.ts";

const settingsSchema = z.object({
  url: z
    .string()
    .url()
    .refine((value) =>
      /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(value.replace(/\/$/, "")),
    ),
  key: z.string().min(1),
  token: z.string().max(8192).default(""),
});
type SourceSettings = z.infer<typeof settingsSchema>;
async function checkWorker({
  workerUrl,
  token,
}: {
  workerUrl: string;
  token: string;
}) {
  if (token.length < 32)
    throw Error(
      "WORKER_TOKEN doit contenir au moins 32 caractères pour l’activation.",
    );
  const response = await fetch(workerUrl, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action: "health" }),
  });
  const body: unknown = await response.json().catch(() => null);
  if (
    !response.ok ||
    !z
      .object({ state: z.literal("ready"), collectionVersion: z.literal(1) })
      .safeParse(body).success
  )
    throw Error(
      `Worker non prêt (HTTP ${response.status}). Déployer la dernière version et vérifier WORKER_TOKEN avant l’activation.`,
    );
}
/** Reads local server settings without exposing their values in logs. */
export async function readSourceSettings({
  root,
  inherited,
}: {
  root: string;
  inherited: NodeJS.ProcessEnv;
}) {
  const local = await readLocalEnvironment({ root, inherited });
  const parsed = settingsSchema.safeParse({
    url:
      inherited.SUPABASE_URL ?? local.SUPABASE_URL ?? local.VITE_SUPABASE_URL,
    key: inherited.SUPABASE_SERVICE_ROLE_KEY ?? local.SUPABASE_SERVICE_ROLE_KEY,
    token: inherited.WORKER_TOKEN ?? local.WORKER_TOKEN,
  });
  if (!parsed.success)
    throw Error(
      "Configurer localement SUPABASE_URL (projet hébergé) et SUPABASE_SERVICE_ROLE_KEY. La clé serveur ne doit pas être préfixée VITE_.",
    );
  return parsed.data;
}
/** Creates the control client and optionally verifies worker readiness without processing a job. */
export async function connectSourceAutomation({
  settings,
  verifyWorker,
}: {
  settings: SourceSettings;
  verifyWorker: boolean;
}) {
  const workerUrl = new URL("/functions/v1/worker", settings.url).href;
  if (verifyWorker) await checkWorker({ workerUrl, token: settings.token });
  const client = createClient<WorkerDatabase>(settings.url, settings.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { client, workerUrl, token: settings.token };
}
