import { afterEach, expect, it, vi } from "vitest";
import { requestAdmin } from "../src/pages/admin/api";
import { createBrowserBackend } from "../src/lib/backend";

afterEach(() => vi.unstubAllGlobals());

it("reports the HTTP status of an unreadable response without exposing its contents", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockResolvedValue(
      new Response("private deployment error", {
        status: 500,
        headers: { "Content-Type": "text/plain" },
      }),
    ),
  );
  const backend = createBrowserBackend({
    url: "https://project.supabase.co",
    publicKey: "public-key",
    adminPath: "/api/admin",
  });
  if (!backend) throw Error("Missing test backend");
  const response = await requestAdmin({
    backend,
    accessToken: "test-session",
    request: { action: "overview" },
  });
  expect(response).toEqual({
    kind: "error",
    code: "invalid_response",
    message:
      "L’API admin a renvoyé une réponse illisible (HTTP 500). Vérifiez les journaux du service admin.",
  });
});
