import type { IncomingMessage, ServerResponse } from "node:http";
import { forwardAdminRequest } from "../server/admin/proxy.ts";
/** Bridges the same-origin Vercel endpoint to the authenticated Supabase admin function. */
export default async function handleAdmin(
  request: IncomingMessage & { body?: unknown },
  response: ServerResponse,
) {
  const result = await forwardAdminRequest({
    method: request.method,
    authorization: request.headers.authorization,
    body: request.body,
    config: {
      url: process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL,
      publicKey:
        process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY,
    },
    fetchUpstream: fetch,
  });
  response.statusCode = result.status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(await result.text());
}
