import { test, expect } from "@playwright/test";
for (const width of [320, 360, 390, 430, 768])
  test(`fil, cinq lignes et volets à ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: "Encadrer les loyers : un dispositif appelé à durer ?",
      }),
    ).toBeVisible();
    expect(
      await page
        .locator(".intro")
        .evaluateAll((elements) =>
          elements.every(
            (el) =>
              el.scrollHeight <=
              parseFloat(getComputedStyle(el).lineHeight) * 5 + 1,
          ),
        ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const summary = page.locator("article").first().locator("summary").first();
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Les clés du dossier" }).first(),
    ).toBeVisible();
    // The browser dispatches the toggle event that persists the state asynchronously.
    await page.waitForFunction(() =>
      Object.values(sessionStorage).includes("open"),
    );
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Les clés du dossier" }).first(),
    ).toBeVisible();
    await page.locator("article").first().getByText("LCP ·").click();
    await expect(
      page
        .getByRole("link", { name: "Lire la publication originale ↗" })
        .first(),
    ).toBeVisible();
    if (width === 390)
      await page.screenshot({
        path: "test-results/prisme-mobile.png",
        fullPage: true,
      });
  });
