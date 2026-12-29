import { test, expect } from "@playwright/test";
import { adminRequestSchema } from "../../supabase/functions/admin/schemas";
import { installTestSession } from "./admin-fixture";

const inventory = {
  documents: 10,
  versions: 12,
  pressArticles: 4,
  actors: 574,
  groups: 74,
  scrutins: 100,
  imports: 1,
  publications: 2,
  pendingRevisions: 1,
  queuedJobs: 0,
  heldJobs: 0,
  assemblySources: 2,
  pressSources: 3,
  downloads: 2,
  workerScheduled: true,
  day: "2026-03-29",
  sourcesToday: 2,
};

test("fetch sélectionne tout par défaut, permet la presse seule et ferme la modale après mise en file", async ({
  page,
}) => {
  await installTestSession(page);
  const requests: unknown[] = [];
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
    const request = adminRequestSchema.parse(route.request().postDataJSON());
    let body: unknown = {
      kind: "overview",
      overview: { imports: [], jobs: [], pending: [], inventory },
    };
    if (request.action === "fetch_sources") {
      requests.push(request);
      body = {
        kind: "fetch_requested",
        result: {
          selected: 3,
          queued: 3,
          busy: 0,
          assembly: 0,
          press: 3,
          workerScheduled: true,
        },
      };
    }
    await route.fulfill({
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(body),
    });
  });
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Données présentes dans Supabase" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Fetch · Forcer une actualisation" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Forcer une actualisation" });
  await expect(dialog.getByLabel("Tout sélectionner")).toBeChecked();
  await expect(
    dialog.getByLabel("Toutes les données de l’Assemblée nationale"),
  ).toBeChecked();
  await expect(
    dialog.getByLabel("Tous les articles des journaux configurés"),
  ).toBeChecked();
  await dialog
    .getByLabel("Toutes les données de l’Assemblée nationale")
    .uncheck();
  await expect(dialog.getByLabel("Tout sélectionner")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Lancer le fetch" }).click();
  await expect(dialog).not.toBeVisible();
  expect(requests).toEqual([
    { action: "fetch_sources", assembly: false, press: true },
  ]);
  await expect(
    page.getByRole("status").filter({ hasText: "3 collectes ajoutées" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Fetch · Forcer une actualisation" })
    .click();
  await expect(dialog.getByLabel("Tout sélectionner")).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await page.setViewportSize({ width: 390, height: 900 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/admin-operations.png",
    fullPage: true,
  });
});

test("la génération du jour demande une mise en file sans date client et explique une absence de sources éligibles", async ({
  page,
}) => {
  await installTestSession(page);
  const requests: unknown[] = [];
  await page.route("**/functions/v1/admin", async (route) => {
    const request = adminRequestSchema.parse(route.request().postDataJSON());
    let body: unknown = {
      kind: "overview",
      overview: { imports: [], jobs: [], pending: [], inventory },
    };
    if (request.action === "generate_today") {
      requests.push(request);
      body = {
        kind: "generation_requested",
        result: {
          day: inventory.day,
          sourcesToday: 2,
          eligible: 0,
          queued: 0,
          existing: 0,
          remaining: 0,
          workerScheduled: true,
        },
      };
    }
    await route.fulfill({
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(body),
    });
  });
  await page.goto("/admin");
  await page
    .getByRole("button", { name: "Générer les articles du jour" })
    .click();
  expect(requests).toEqual([{ action: "generate_today" }]);
  await expect(
    page.getByText("Aucune mesure éligible", { exact: false }),
  ).toBeVisible();
});
