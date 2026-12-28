import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { projectSchema } from "./schemas.ts";
import type { RunCommand } from "./types.ts";
async function readProject(root: string) {
  const text = await readFile(
    resolve(root, ".vercel/project.json"),
    "utf8",
  ).catch((error) => {
    if (z.object({ code: z.literal("ENOENT") }).safeParse(error).success)
      return null;
    throw Error("Impossible de lire le lien local vers Vercel.");
  });
  if (text === null) return null;
  try {
    const raw: unknown = JSON.parse(text);
    return projectSchema.parse(raw);
  } catch {
    throw Error(
      "Le fichier .vercel/project.json est invalide. Relancez vercel link.",
    );
  }
}
/** Authenticates when needed and reuses an existing project link without recreating it. */
export async function ensureProject({
  root,
  run,
}: {
  root: string;
  run: RunCommand;
}) {
  const identity = await run({ args: ["whoami"] });
  if (identity.status !== 0) {
    const login = await run({ args: ["login"], isInteractive: true });
    if (login.status !== 0) throw Error("La connexion Vercel a échoué.");
  }
  const existing = await readProject(root);
  if (existing) return existing;
  const linked = await run({ args: ["link"], isInteractive: true });
  if (linked.status !== 0) throw Error("Aucun projet Vercel n’a été associé.");
  const project = await readProject(root);
  if (!project) throw Error("Le lien vers le projet Vercel est introuvable.");
  return project;
}
