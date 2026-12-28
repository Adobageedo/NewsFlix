import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { HttpModel } from "../_shared/ai.ts";
import type { WorkerDatabase } from "./types.ts";
import { handleWorkerRequest } from "./handler.ts";
const environment = z
  .object({
    SUPABASE_URL: z.string().url(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
    WORKER_TOKEN: z.string().default(""),
    PORT: z.coerce.number().int().default(8000),
    AI_PROVIDER: z.enum(["anthropic", "openai"]).default("anthropic"),
    AI_ENDPOINT: z.string().url().optional(),
    AI_MODEL: z.string().default("claude-sonnet-4-6"),
    ANTHROPIC_API_KEY: z.string().default(""),
    AI_API_KEY: z.string().default(""),
    AI_DAILY_CALL_LIMIT: z.coerce.number().int().nonnegative().default(40),
    AI_DAILY_TOKEN_LIMIT: z.coerce.number().int().nonnegative().default(100000),
  })
  .parse(
    Object.fromEntries(
      [
        "SUPABASE_URL",
        "SUPABASE_SERVICE_ROLE_KEY",
        "WORKER_TOKEN",
        "PORT",
        "AI_PROVIDER",
        "AI_ENDPOINT",
        "AI_MODEL",
        "ANTHROPIC_API_KEY",
        "AI_API_KEY",
        "AI_DAILY_CALL_LIMIT",
        "AI_DAILY_TOKEN_LIMIT",
      ].map((key) => [key, Deno.env.get(key)]),
    ),
  );
const client = createClient<WorkerDatabase>(
  environment.SUPABASE_URL,
  environment.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);
const endpoint =
  environment.AI_ENDPOINT ??
  (environment.AI_PROVIDER === "anthropic"
    ? "https://api.anthropic.com/v1/messages"
    : "https://api.openai.com/v1/chat/completions");
const key =
  environment.AI_PROVIDER === "anthropic"
    ? environment.ANTHROPIC_API_KEY || environment.AI_API_KEY
    : environment.AI_API_KEY;
const model = new HttpModel({
  provider: environment.AI_PROVIDER,
  endpoint,
  key,
  model: environment.AI_MODEL,
});
const limits = {
  calls: environment.AI_DAILY_CALL_LIMIT,
  tokens: environment.AI_DAILY_TOKEN_LIMIT,
  model: environment.AI_MODEL,
};
Deno.serve({ port: environment.PORT }, (request) =>
  handleWorkerRequest({
    request,
    client,
    secret: environment.WORKER_TOKEN,
    now: Date.now(),
    model,
    limits,
  }),
);
