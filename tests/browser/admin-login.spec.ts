import { test, expect } from "@playwright/test";
import { adminUserId } from "./admin-fixture";
test("la connexion utilise le mot de passe sans envoyer de lien", async ({
  page,
}) => {
  let passwordRequests = 0;
  let otpRequests = 0;
  await page.route("**/auth/v1/otp", (route) => {
    otpRequests++;
    return route.abort();
  });
  await page.route("**/auth/v1/token?grant_type=password", async (route) => {
    passwordRequests++;
    const body: unknown = route.request().postDataJSON();
    expect(body).toMatchObject({
      email: "admin@example.test",
      password: "synthetic-password",
    });
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        access_token: "synthetic-browser-test-token",
        refresh_token: "synthetic-refresh-token",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
        user: {
          id: adminUserId,
          email: "admin@example.test",
          aud: "authenticated",
          role: "authenticated",
          app_metadata: {},
          user_metadata: {},
          created_at: "2026-01-01T10:00:00Z",
        },
      }),
    });
  });
  await page.route("**/functions/v1/admin", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        kind: "overview",
        overview: { imports: [], jobs: [], pending: [] },
      }),
    }),
  );
  await page.goto("/admin");
  await expect(
    page.getByLabel("Mot de passe", { exact: true }),
  ).toHaveAttribute("type", "password");
  await page.getByLabel("Adresse e-mail").fill("admin@example.test");
  await page
    .getByLabel("Mot de passe", { exact: true })
    .fill("synthetic-password");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ajouter une source officielle" }),
  ).toBeVisible();
  expect(passwordRequests).toBe(1);
  expect(otpRequests).toBe(0);
});
test("un mauvais mot de passe conserve le formulaire et affiche une erreur claire", async ({
  page,
}) => {
  await page.route("**/auth/v1/token?grant_type=password", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        code: "invalid_credentials",
        msg: "Invalid login credentials",
      }),
    }),
  );
  await page.goto("/admin");
  await page.getByLabel("Adresse e-mail").fill("admin@example.test");
  await page.getByLabel("Mot de passe", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Adresse e-mail ou mot de passe incorrect.",
  );
  await expect(
    page.getByRole("button", { name: "Se connecter", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole("heading", { name: "Ajouter une source officielle" }),
  ).toHaveCount(0);
});
