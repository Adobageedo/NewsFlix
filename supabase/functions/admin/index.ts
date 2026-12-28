import { z } from "zod";
import { createAdminServices } from "./services.ts";
import { handleAdminRequest } from "./handler.ts";

const configSchema = z.object({
  url: z.string().url(),
  serviceRoleKey: z.string().min(1),
  allowedOrigins: z.array(z.string().url()),
  port: z.coerce.number().int().positive(),
});
const config = configSchema.parse({
  url: Deno.env.get("SUPABASE_URL"),
  serviceRoleKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  allowedOrigins: (Deno.env.get("ADMIN_ORIGINS") ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  port: Deno.env.get("PORT") ?? "8000",
});
const services = createAdminServices(config);
Deno.serve({ port: config.port }, (request) =>
  handleAdminRequest({
    request,
    config,
    services,
    importId: crypto.randomUUID(),
  }),
);
