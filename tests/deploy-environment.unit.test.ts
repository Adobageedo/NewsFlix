import { it, expect } from "vitest";
import { mergeLocalEnvironment } from "../scripts/deploy/environment";
import { validatePublicVariables } from "../scripts/deploy/validation";
it("merges quoted multiline dotenv values without executing shell expansions", () => {
  const env = mergeLocalEnvironment({
    sources: [
      'ANTHROPIC_API_KEY="first"\nPRIVATE_CERT="line 1\nline 2"\nLITERAL="$(echo should-not-run)"',
      'ANTHROPIC_API_KEY="second"\nEMPTY=',
    ],
    inherited: { ANTHROPIC_API_KEY: "inherited" },
  });
  expect(env).toEqual({
    ANTHROPIC_API_KEY: "inherited",
    PRIVATE_CERT: "line 1\nline 2",
    LITERAL: "$(echo should-not-run)",
  });
});
it("derives only public Supabase aliases and excludes deployment credentials", () => {
  const env = mergeLocalEnvironment({
    sources: [
      "SUPABASE_URL=https://test.supabase.co\nSUPABASE_ANON_KEY=public-key\nSUPABASE_SERVICE_ROLE_KEY=server-key\nVERCEL_TOKEN=deploy-token\nSUPABASE_ACCESS_TOKEN=management-token",
    ],
    inherited: { PATH: "/never-upload" },
  });
  expect(env.VITE_SUPABASE_URL).toBe("https://test.supabase.co");
  expect(env.VITE_SUPABASE_ANON_KEY).toBe("public-key");
  expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe("server-key");
  expect(env).not.toHaveProperty("VERCEL_TOKEN");
  expect(env).not.toHaveProperty("SUPABASE_ACCESS_TOKEN");
  expect(env).not.toHaveProperty("PATH");
});
it("blocks privileged keys in browser variables, including misnamed service-role JWTs", () => {
  const jwt = `header.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.signature`;
  expect(() =>
    validatePublicVariables({ VITE_SUPABASE_ANON_KEY: jwt }),
  ).toThrow("service_role");
  expect(() =>
    validatePublicVariables({ VITE_SUPABASE_ANON_KEY: "sb_secret_server" }),
  ).toThrow("clé serveur");
  expect(() =>
    validatePublicVariables({ VITE_ANTHROPIC_API_KEY: "private-key" }),
  ).toThrow("navigateur");
});
it("refuses production HTTP endpoints before any upload", () => {
  expect(() =>
    validatePublicVariables({ VITE_SUPABASE_URL: "http://127.0.0.1:54321" }),
  ).toThrow("HTTPS");
});
