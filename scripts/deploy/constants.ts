export const environmentFiles = [
  "Website/.env",
  "Website/.env.local",
  "Website/.env.production",
  "Website/.env.production.local",
  ".env",
  ".env.local",
  ".env.production",
  ".env.production.local",
];
export const deploymentOnlyNames = new Set([
  "VERCEL_TOKEN",
  "VERCEL_PROJECT_ID",
  "VERCEL_ORG_ID",
  "VERCEL_TEAM_ID",
  "SUPABASE_ACCESS_TOKEN",
  "SUPABASE_DB_PASSWORD",
  "GITHUB_TOKEN",
  "GH_TOKEN",
]);
export const requiredPublicNames = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_ANON_KEY",
];
