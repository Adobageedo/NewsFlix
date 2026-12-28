import { expect, it, vi } from "vitest";
import { handleAdminRequest } from "../../supabase/functions/admin/handler";
import {
  buildRequest,
  config,
  createRequest,
  createServices,
  importId,
  record,
  userId,
} from "./fixture";
it("rejects disallowed browser origins before authentication or upload signing", async () => {
  const services = createServices();
  const request = buildRequest({
    body: createRequest,
    origin: "https://evil.example",
  });
  const response = await handleAdminRequest({
    request,
    config,
    services,
    importId,
  });
  expect(response.status).toBe(403);
  expect(response.headers.has("Access-Control-Allow-Origin")).toBe(false);
  expect(services.getUser).not.toHaveBeenCalled();
  expect(services.signUpload).not.toHaveBeenCalled();
});
it("does not trust a missing session or a client claim of administrator status", async () => {
  const services = createServices();
  const request = buildRequest({
    body: { ...createRequest, isAdmin: true },
    token: "",
  });
  const response = await handleAdminRequest({
    request,
    config,
    services,
    importId,
  });
  expect(response.status).toBe(401);
  expect(services.createImport).not.toHaveBeenCalled();
});
it("verifies membership after validating the session and before parsing an import", async () => {
  const services = createServices();
  vi.spyOn(services, "isAdmin").mockResolvedValue(false);
  const request = buildRequest({ body: createRequest });
  const response = await handleAdminRequest({
    request,
    config,
    services,
    importId,
  });
  expect(services.isAdmin).toHaveBeenCalledWith(userId);
  expect(response.status).toBe(403);
  expect(services.createImport).not.toHaveBeenCalled();
});
it("signs only the private path returned by the reserved import, never the filename", async () => {
  const services = createServices();
  const request = buildRequest({ body: createRequest });
  const response = await handleAdminRequest({
    request,
    config,
    services,
    importId,
  });
  expect(response.status).toBe(200);
  expect(services.createImport).toHaveBeenCalledWith({
    userId,
    importId,
    request: createRequest,
  });
  expect(services.signUpload).toHaveBeenCalledWith(record.path);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
    "https://prisme.example",
  );
});
it("requires an uploaded file before queueing and surfaces conflicts without claiming success", async () => {
  const services = createServices();
  vi.spyOn(services, "queueImport").mockResolvedValue(false);
  const request = buildRequest({ body: { action: "queue", importId } });
  const response = await handleAdminRequest({
    request,
    config,
    services,
    importId,
  });
  expect(response.status).toBe(409);
  expect(services.queueImport).toHaveBeenCalledWith({ userId, importId });
});
it("does not leak a service exception, token or upstream response", async () => {
  const services = createServices();
  vi.spyOn(services, "getOverview").mockRejectedValue(
    Error("secret-service-role-upstream-details"),
  );
  const request = buildRequest({ body: { action: "overview" } });
  const response = await handleAdminRequest({
    request,
    config,
    services,
    importId,
  });
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain(
    "secret-service-role-upstream-details",
  );
});
it("holds metadata without an exact measure reference or a matching supported extension", async () => {
  const services = createServices();
  const noReference = await handleAdminRequest({
    request: buildRequest({ body: { ...createRequest, measureRefs: [] } }),
    config,
    services,
    importId,
  });
  const mismatchedSuffix = await handleAdminRequest({
    request: buildRequest({
      body: { ...createRequest, filename: "source.pdf" },
    }),
    config,
    services,
    importId,
  });
  expect(noReference.status).toBe(409);
  expect(mismatchedSuffix.status).toBe(409);
  expect(services.signUpload).not.toHaveBeenCalled();
});
it("refuses oversized chunked metadata before reserving an import", async () => {
  const services = createServices();
  const request = buildRequest({
    body: { ...createRequest, extra: "x".repeat(40_000) },
  });
  const response = await handleAdminRequest({
    request,
    config,
    services,
    importId,
  });
  expect(response.status).toBe(400);
  expect(services.createImport).not.toHaveBeenCalled();
});
it("answers approved preflight without requiring a session or running an operation", async () => {
  const services = createServices();
  const response = await handleAdminRequest({
    request: buildRequest({ method: "OPTIONS", token: "" }),
    config,
    services,
    importId,
  });
  expect(response.status).toBe(204);
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
    "https://prisme.example",
  );
  expect(services.getUser).not.toHaveBeenCalled();
});
