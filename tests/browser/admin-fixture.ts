import type { Page } from "@playwright/test";
export const adminUserId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const importId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
export const imported = {
  id: importId,
  filename: "debat.txt",
  kind: "debate",
  format: "text",
  path: `manual/${importId}.txt`,
  source_url: "https://www.assemblee-nationale.fr/test",
  origin_id: "11111111-1111-4111-8111-111111111111",
  author: "Intervenant de test",
  measure_refs: ["PIONTEST123"],
  status: "queued",
  created_at: "2026-01-01T10:00:00Z",
  error: null,
};
/** Installs a test-only Supabase browser session without contacting an identity provider. */
export async function installTestSession(page: Page) {
  await page.addInitScript(
    ({ userId }) => {
      localStorage.setItem(
        "sb-127-auth-token",
        JSON.stringify({
          access_token: "synthetic-browser-test-token",
          refresh_token: "synthetic-refresh-token",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          expires_in: 3600,
          token_type: "bearer",
          user: {
            id: userId,
            email: "admin@example.test",
            aud: "authenticated",
            role: "authenticated",
            app_metadata: {},
            user_metadata: {},
            created_at: "2026-01-01T10:00:00Z",
          },
        }),
      );
    },
    { userId: adminUserId },
  );
}
