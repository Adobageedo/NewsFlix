import { test, expect } from "@playwright/test";
import { adminRequestSchema } from "../../supabase/functions/admin/schemas";
import { installTestSession, imported, importId } from "./admin-fixture";
test("la connexion admin est demandée sans exposer le formulaire de dépôt", async ({
  page,
}) => {
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Se connecter" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Ajouter une source officielle" }),
  ).toHaveCount(0);
});
test("un compte sans autorisation ne voit pas les outils admin", async ({
  page,
}) => {
  await installTestSession(page);
  await page.route("**/functions/v1/admin", (route) =>
    route.fulfill({
      status: 403,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        kind: "error",
        code: "forbidden",
        message: "Accès réservé aux administrateurs.",
      }),
    }),
  );
  await page.goto("/admin");
  await expect(page.getByRole("alert")).toContainText("Accès réservé");
  await expect(
    page.getByRole("heading", { name: "Ajouter une source officielle" }),
  ).toHaveCount(0);
});
test("un dépôt signé est mis en file puis affiché dans le suivi", async ({
  page,
}) => {
  await installTestSession(page);
  let hasQueued = false;
  const actions: string[] = [];
  await page.route("**/functions/v1/admin", async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization,apikey,content-type",
        },
      });
      return;
    }
    const raw: unknown = route.request().postDataJSON();
    const request = adminRequestSchema.parse(raw);
    actions.push(request.action);
    let body: unknown;
    switch (request.action) {
      case "overview":
        body = {
          kind: "overview",
          overview: {
            imports: hasQueued ? [imported] : [],
            jobs: [],
            pending: [],
          },
        };
        break;
      case "create":
        body = {
          kind: "created",
          import: { ...imported, status: "uploading" },
          upload: { path: imported.path, token: "synthetic-scoped-token" },
        };
        break;
      case "queue":
        hasQueued = true;
        body = { kind: "queued", importId };
        break;
      case "retry":
        body = { kind: "retried", importId };
        break;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(body),
    });
  });
  await page.route("**/storage/v1/object/upload/sign/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ Key: imported.path }),
    }),
  );
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Ajouter une source officielle" }),
  ).toBeVisible();
  await page.getByLabel("Fichier", { exact: true }).setInputFiles({
    name: "debat.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Intervention synthétique pour le test de dépôt."),
  });
  await page
    .getByLabel("URL de la source officielle")
    .fill(imported.source_url);
  await page.getByLabel("Auteur ou intervenant").fill("Intervenant de test");
  await page.getByLabel("Références législatives exactes").fill("PIONTEST123");
  await page
    .getByRole("button", { name: "Déposer et lancer l’import" })
    .click();
  await expect(
    page.getByText("Fichier déposé, import en file.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "debat.txt" })).toBeVisible();
  expect(actions).toContain("create");
  expect(actions).toContain("queue");

  await page.setViewportSize({ width: 390, height: 900 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/prisme-admin.png",
    fullPage: true,
  });
});
