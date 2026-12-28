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
        "Le service admin est indisponible. Réessayez après avoir vérifié votre connexion.",
    };
  const raw: unknown = await result.json().catch(() => null);
  const parsed = adminResponseSchema.safeParse(raw);
  if (!parsed.success)
    return {
      kind: "error",
      code: "invalid_response",
      message: "Le service admin a renvoyé une réponse inattendue.",
    };
  return parsed.data;
}
