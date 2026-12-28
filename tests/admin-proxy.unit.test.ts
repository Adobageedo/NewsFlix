import { it, expect, vi } from "vitest";
import { forwardAdminRequest } from "../server/admin/proxy";
const config = { url: "https://project.supabase.co", publicKey: "public-key" };
const input = {
  method: "POST",
  authorization: "Bearer user-session",
  body: { action: "overview" },
  config,
};
it("forwards only the session and public project key, without browser Origin or cookies", async () => {
  const requests: Request[] = [];
  const fetchUpstream: typeof fetch = async (url, init) => {
    requests.push(new Request(url, init));
    return Response.json({
      kind: "overview",
      overview: { imports: [], jobs: [], pending: [] },
    });
  };
  const response = await forwardAdminRequest({ ...input, fetchUpstream });
  expect(response.status).toBe(200);
  const request = requests[0];
  if (!request) throw Error("Missing request");
  expect(request.url).toBe("https://project.supabase.co/functions/v1/admin");
  expect(request.headers.get("authorization")).toBe("Bearer user-session");
  expect(request.headers.get("apikey")).toBe("public-key");
  expect(request.headers.has("origin")).toBe(false);
  expect(request.headers.has("cookie")).toBe(false);
  expect(request.redirect).toBe("error");
  expect(response.headers.get("cache-control")).toBe("no-store");
});
it("rejects unauthenticated or malformed commands before contacting Supabase", async () => {
  const fetchUpstream = vi.fn<typeof fetch>();
  expect(
    (
      await forwardAdminRequest({
        ...input,
        authorization: undefined,
        fetchUpstream,
      })
    ).status,
  ).toBe(401);
  expect(
    (
      await forwardAdminRequest({
        ...input,
        body: { action: "overview", target: "https://evil.example" },
        fetchUpstream,
      })
    ).status,
  ).toBe(400);
  expect(fetchUpstream).not.toHaveBeenCalled();
});
it("identifies an undeployed function without exposing upstream error details", async () => {
  const fetchUpstream: typeof fetch = async () =>
    Response.json(
      { code: "NOT_FOUND", message: "private upstream detail" },
      { status: 404 },
    );
  const response = await forwardAdminRequest({ ...input, fetchUpstream });
  const text = await response.text();
  expect(response.status).toBe(503);
  expect(text).toContain("admin_not_deployed");
  expect(text).not.toContain("private upstream detail");
});
it("preserves authenticated admin denial without granting access through the proxy", async () => {
  const fetchUpstream: typeof fetch = async () =>
    Response.json(
      {
        kind: "error",
        code: "forbidden",
        message: "Accès réservé aux administrateurs.",
      },
      { status: 403 },
    );
  const response = await forwardAdminRequest({ ...input, fetchUpstream });
  expect(response.status).toBe(403);
  expect(await response.text()).toContain("forbidden");
});
it("reports network failures as backend failures and rejects malformed project configuration", async () => {
  const fetchUpstream = vi
    .fn<typeof fetch>()
    .mockRejectedValue(Error("secret upstream failure"));
  const response = await forwardAdminRequest({ ...input, fetchUpstream });
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("secret upstream failure");
  const misconfigured = await forwardAdminRequest({
    ...input,
    config: { url: "http://localhost:54321", publicKey: "key" },
    fetchUpstream,
  });
  expect(misconfigured.status).toBe(503);
  expect(fetchUpstream).toHaveBeenCalledTimes(1);
});
