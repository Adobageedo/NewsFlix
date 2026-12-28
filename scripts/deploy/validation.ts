import { z } from "zod";
import type { LocalEnvironment } from "./types.ts";
function isPrivatePublicKey(name: string) {
  if (!name.startsWith("VITE_")) return false;
  return /SECRET|PRIVATE|PASSWORD|SERVICE_ROLE|ACCESS_TOKEN|ANTHROPIC|OPENAI/.test(
    name,
  );
}
/** Rejects privileged browser values and non-HTTPS production endpoints before uploading them. */
export function validatePublicVariables(environment: LocalEnvironment) {
  for (const name of Object.keys(environment)) {
    if (isPrivatePublicKey(name))
      throw Error(
        `La variable ${name} ne peut pas être exposée au navigateur.`,
      );
  }
  const url = environment.VITE_SUPABASE_URL;
  if (url) {
    const parsed = z.string().url().safeParse(url);
    if (!parsed.success || new URL(url).protocol !== "https:")
      throw Error("VITE_SUPABASE_URL doit être une URL HTTPS de production.");
  }
  const key = environment.VITE_SUPABASE_ANON_KEY;
  if (!key) return;
  if (key.startsWith("sb_secret_") || key.startsWith("sk-"))
    throw Error("La clé publique Supabase contient une clé serveur.");
  const payload = key.split(".")[1];
  if (!payload) return;
  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return;
  }
  const parsed = z.object({ role: z.string().optional() }).safeParse(claims);
  if (parsed.success && parsed.data.role === "service_role")
    throw Error(
      "La clé service_role Supabase ne peut pas être exposée au navigateur.",
    );
}
