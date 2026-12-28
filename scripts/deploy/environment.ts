import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { z } from "zod";
import {
  deploymentOnlyNames,
  environmentFiles,
  requiredPublicNames,
} from "./constants.ts";
import type { LocalEnvironment } from "./types.ts";
function isApplicationVariable(name: string) {
  if (deploymentOnlyNames.has(name)) return false;
  if (name.startsWith("VERCEL_")) return false;
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
}
/** Merges dotenv sources in order, preserving multiline values and excluding deployment credentials. */
export function mergeLocalEnvironment({
  sources,
  inherited,
}: {
  sources: string[];
  inherited: NodeJS.ProcessEnv;
}): LocalEnvironment {
  const merged: LocalEnvironment = {};
  for (const source of sources) Object.assign(merged, parseEnv(source));
  const result: LocalEnvironment = {};
  for (const name of Object.keys(merged)) {
    if (!isApplicationVariable(name)) continue;
    const value = inherited[name] ?? merged[name];
    if (typeof value === "string" && value.trim()) result[name] = value;
  }
  result.VITE_SUPABASE_URL ??= result.SUPABASE_URL;
  result.VITE_SUPABASE_ANON_KEY ??=
    result.SUPABASE_ANON_KEY ?? result.SUPABASE_PUBLISHABLE_KEY;
  for (const name of requiredPublicNames) {
    const value = inherited[name];
    if (value?.trim()) result[name] = value;
  }
  for (const [name, value] of Object.entries(result)) {
    if (!value) delete result[name];
  }
  return result;
}
/** Reads production dotenv files without executing their contents. */
export async function readLocalEnvironment({
  root,
  inherited,
}: {
  root: string;
  inherited: NodeJS.ProcessEnv;
}) {
  const sources: string[] = [];
  for (const file of environmentFiles) {
    const source = await readFile(resolve(root, file), "utf8").catch(
      (error) => {
        const parsed = z.object({ code: z.literal("ENOENT") }).safeParse(error);
        if (parsed.success) return null;
        throw Error(`Impossible de lire ${file}.`);
      },
    );
    if (source !== null) sources.push(source);
  }
  return mergeLocalEnvironment({ sources, inherited });
}
