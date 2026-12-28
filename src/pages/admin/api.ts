import type { BrowserBackend } from "../../lib/backend";
import { adminResponseSchema } from "../../../supabase/functions/admin/schemas";
import type {
  AdminRequest,
  AdminResponse,
} from "../../../supabase/functions/admin/types";
/** Sends an authenticated administration command and validates its response. */
export async function requestAdmin({
  backend,
  accessToken,
  request,
}: {
  backend: BrowserBackend;
  accessToken: string;
  request: AdminRequest;
}): Promise<AdminResponse> {
  const result = await fetch(backend.adminUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: backend.publicKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
  }).catch(() => null);
  if (!result)
    return {
      kind: "error",
      code: "network",
      message:
        "Impossible de joindre l’API admin. Vérifiez son déploiement et la configuration du domaine autorisé.",
    };
  const raw: unknown = await result.json().catch(() => null);
  const parsed = adminResponseSchema.safeParse(raw);
  if (!parsed.success && result.status === 404)
    return {
      kind: "error",
      code: "admin_not_deployed",
      message:
        "L’API admin n’est pas déployée. Vérifiez les fonctions Supabase et Vercel.",
    };
  if (!parsed.success && result.status === 401)
    return {
      kind: "error",
      code: "unauthenticated",
      message: "La session a expiré. Déconnectez-vous puis reconnectez-vous.",
    };
  if (!parsed.success)
    return {
      kind: "error",
      code: "invalid_response",
      message: `L’API admin a renvoyé une réponse illisible (HTTP ${result.status}). Vérifiez les journaux du service admin.`,
    };
  return parsed.data;
}
