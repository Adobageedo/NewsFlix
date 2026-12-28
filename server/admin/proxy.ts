import { z } from "zod";
import {
  adminRequestSchema,
  adminResponseSchema,
} from "../../supabase/functions/admin/schemas.ts";
const configSchema = z.object({
  url: z
    .string()
    .url()
    .refine((value) => {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    }),
  publicKey: z.string().min(1),
});
function errorResponse({
  code,
  message,
  status,
}: {
  code: string;
  message: string;
  status: number;
}) {
  return Response.json(
    { kind: "error", code, message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
function upstreamError(status: number) {
  if (status === 404)
    return errorResponse({
      status: 503,
      code: "admin_not_deployed",
      message:
        "La fonction admin n’est pas déployée sur Supabase. Déployez-la pour activer l’administration.",
    });
  if (status === 401)
    return errorResponse({
      status: 401,
      code: "unauthenticated",
      message: "La session a expiré. Déconnectez-vous puis reconnectez-vous.",
    });
  if (status === 403)
    return errorResponse({
      status: 403,
      code: "forbidden",
      message: "Accès réservé aux administrateurs.",
    });
  return errorResponse({
    status: 503,
    code: "upstream_unavailable",
    message:
      "Le service admin Supabase est indisponible. Vérifiez le déploiement et les journaux de la fonction admin.",
  });
}
/** Forwards validated admin commands to the configured project without forwarding browser CORS headers. */
export async function forwardAdminRequest({
  method,
  authorization,
  body,
  config,
  fetchUpstream,
}: {
  method: string | undefined;
  authorization: string | undefined;
  body: unknown;
  config: unknown;
  fetchUpstream: typeof fetch;
}): Promise<Response> {
  if (method !== "POST")
    return errorResponse({
      status: 405,
      code: "method_not_allowed",
      message: "Méthode non autorisée.",
    });
  if (!/^Bearer [^\s]{1,8192}$/.test(authorization ?? ""))
    return errorResponse({
      status: 401,
      code: "unauthenticated",
      message: "Connexion requise ou session expirée.",
    });
  const settings = configSchema.safeParse(config);
  if (!settings.success)
    return errorResponse({
      status: 503,
      code: "configuration",
      message:
        "La connexion Supabase de l’administration n’est pas configurée sur Vercel.",
    });
  const parsed = adminRequestSchema.safeParse(body);
  if (!parsed.success)
    return errorResponse({
      status: 400,
      code: "invalid_request",
      message: "Requête admin invalide.",
    });
  const payload = JSON.stringify(parsed.data);
  if (new TextEncoder().encode(payload).length > 32000)
    return errorResponse({
      status: 413,
      code: "request_too_large",
      message: "La requête admin est trop volumineuse.",
    });
  const headers = new Headers({
    "Content-Type": "application/json",
    apikey: settings.data.publicKey,
  });
  headers.set("Authorization", authorization ?? "");
  const upstream = await fetchUpstream(
    new URL("/functions/v1/admin", settings.data.url),
    {
      method: "POST",
      headers,
      body: payload,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    },
  ).catch(() => null);
  if (!upstream) return upstreamError(503);
  const raw: unknown = await upstream.json().catch(() => null);
  const result = adminResponseSchema.safeParse(raw);
  if (!result.success) return upstreamError(upstream.status);
  return Response.json(result.data, {
    status: upstream.status,
    headers: { "Cache-Control": "no-store" },
  });
}
