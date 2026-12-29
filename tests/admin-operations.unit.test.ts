import { expect, it, vi } from "vitest";
import { handleAdminRequest } from "../supabase/functions/admin/handler";
import {
  buildRequest,
  config,
  createServices,
  importId,
  userId,
} from "./admin-api/fixture";

it("uses the verified admin identity to enqueue selected source families", async () => {
  const services = createServices();
  const response = await handleAdminRequest({
    request: buildRequest({
      body: { action: "fetch_sources", assembly: false, press: true },
    }),
    config,
    services,
    importId,
  });
  expect(response.status).toBe(200);
  expect(services.fetchSources).toHaveBeenCalledWith({
    userId,
    assembly: false,
    press: true,
  });
  expect(await response.text()).toContain("fetch_requested");
});

it("rejects an empty selection and forged operation metadata before mutation", async () => {
  const services = createServices();
  const empty = await handleAdminRequest({
    request: buildRequest({
      body: { action: "fetch_sources", assembly: false, press: false },
    }),
    config,
    services,
    importId,
  });
  expect(empty.status).toBe(409);
  const forged = await handleAdminRequest({
    request: buildRequest({
      body: { action: "generate_today", userId: "forged", day: "1900-01-01" },
    }),
    config,
    services,
    importId,
  });
  expect(forged.status).toBe(400);
  expect(services.fetchSources).not.toHaveBeenCalled();
  expect(services.generateToday).not.toHaveBeenCalled();
});

it("denies collection and generation to accounts without admin membership", async () => {
  const services = createServices();
  services.isAdmin = vi.fn(async () => false);
  for (const body of [
    { action: "fetch_sources", assembly: true, press: true },
    { action: "generate_today" },
  ]) {
    const response = await handleAdminRequest({
      request: buildRequest({ body }),
      config,
      services,
      importId,
    });
    expect(response.status).toBe(403);
  }
  expect(services.fetchSources).not.toHaveBeenCalled();
  expect(services.generateToday).not.toHaveBeenCalled();
});
