import { afterEach, it, expect, vi } from "vitest";
import { HttpModel } from "../supabase/functions/_shared/ai";
afterEach(() => vi.unstubAllGlobals());
it("sends an Anthropic Messages request and sums input/output token usage", async () => {
  const requests: Request[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push(new Request(input, init));
      return Response.json({
        content: [{ type: "text", text: '{"blocked":"missing source"}' }],
        usage: { input_tokens: 17, output_tokens: 8 },
      });
    }),
  );
  const model = new HttpModel({
    provider: "anthropic",
    endpoint: "https://api.anthropic.com/v1/messages",
    key: "test-secret",
    model: "configured-model",
  });
  expect(await model.prepare({ documents: [] })).toEqual({
    value: { blocked: "missing source" },
    tokens: 25,
  });
  const request = requests[0];
  if (!request) throw Error("Missing request");
  expect(request.headers.get("x-api-key")).toBe("test-secret");
  expect(request.headers.get("anthropic-version")).toBe("2023-06-01");
  expect(request.headers.has("authorization")).toBe(false);
  const body: unknown = await request.json();
  expect(body).toMatchObject({
    model: "configured-model",
    max_tokens: 6000,
    messages: [{ role: "user" }],
  });
});
it("does not call the provider without a key", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const model = new HttpModel({
    provider: "anthropic",
    endpoint: "https://api.anthropic.com/v1/messages",
    key: "",
    model: "configured-model",
  });
  await expect(model.prepare({})).rejects.toThrow("ai_credentials_missing");
  expect(fetch).not.toHaveBeenCalled();
});
it("does not copy provider error bodies or credentials into errors", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response("secret-test-key and sensitive provider response", {
          status: 401,
        }),
    ),
  );
  const model = new HttpModel({
    provider: "anthropic",
    endpoint: "https://api.anthropic.com/v1/messages",
    key: "secret-test-key",
    model: "configured-model",
  });
  await expect(model.prepare({})).rejects.toThrow(/^ai_http_401$/);
});
