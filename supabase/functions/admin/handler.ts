import { adminRequestSchema } from "./schemas.ts";
import type { AdminConfig, AdminServices } from "./types.ts";
import { performAdminAction } from "./actions.ts";
import { getCorsHeaders, isAllowedOrigin, readRequestValue } from "./utils.ts";

const errors = {
  origin_not_allowed: { status: 403, message: "Origine non autorisée." },
  method_not_allowed: { status: 405, message: "Méthode non autorisée." },
  unauthenticated: {
    status: 401,
    message: "Connexion requise ou session expirée.",
  },
  forbidden: { status: 403, message: "Accès réservé aux administrateurs." },
  invalid_request: {
    status: 400,
    message: "Les informations de l’import sont invalides.",
  },
  operation_failed: {
    status: 503,
    message:
      "Le service d’administration est indisponible. Réessayez ultérieurement.",
  },
};
function respondError({
  code,
  headers,
}: {
  code: keyof typeof errors;
  headers: Headers;
}) {
  const { status, message } = errors[code];
  return Response.json({ kind: "error", code, message }, { status, headers });
}
async function processAuthenticatedRequest({
  request,
  token,
  services,
  importId,
  headers,
}: {
  request: Request;
  token: string;
  services: AdminServices;
  importId: string;
  headers: Headers;
}) {
  const user = await services.getUser(token);
  if (!user) return respondError({ code: "unauthenticated", headers });
  const isAdmin = await services.isAdmin(user.id);
  if (!isAdmin) return respondError({ code: "forbidden", headers });
  const value = await readRequestValue(request);
  const parsed = adminRequestSchema.safeParse(value);
  if (!parsed.success)
    return respondError({ code: "invalid_request", headers });
  const response = await performAdminAction({
    request: parsed.data,
    userId: user.id,
    importId,
    services,
  });
  const status = response.kind === "error" ? 409 : 200;
  return Response.json(response, { status, headers });
}

/** A verified administrator's bounded import operation with explicit origin and authentication checks. */
export async function handleAdminRequest({
  request,
  config,
  services,
  importId,
}: {
  request: Request;
  config: AdminConfig;
  services: AdminServices;
  importId: string;
}): Promise<Response> {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin({ origin, allowedOrigins: config.allowedOrigins })) {
    return respondError({
      code: "origin_not_allowed",
      headers: getCorsHeaders(null),
    });
  }
  const headers = getCorsHeaders(origin);
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  if (request.method !== "POST")
    return respondError({ code: "method_not_allowed", headers });
  const authorization = request.headers.get("authorization") ?? "";
  const tokenMatch = /^Bearer ([^\s]{1,8192})$/.exec(authorization);
  const token = tokenMatch?.[1];
  if (!token) return respondError({ code: "unauthenticated", headers });
  try {
    return await processAuthenticatedRequest({
      request,
      token,
      services,
      importId,
      headers,
    });
  } catch {
    return respondError({ code: "operation_failed", headers });
  }
}
