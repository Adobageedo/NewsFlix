# Prisme

Read CODING_STANDARDS.md before editing. The supplied customer-portal CLAUDE reference is preserved in docs/newable/CLAUDE.reference.md. Its Notion board, Scaleway deployment, Nx commands and bare-repository layout describe that other project. Prisme uses the existing isolated cloud checkout, npm scripts, React/Vite, Supabase and Vercel. Do not create a worktree unless the user requests one.

Use named arguments for functions with multiple inputs, runtime schemas at external boundaries, no `any`, no type casts or non-null assertions. Split large files by responsibility. Format UI dates/numbers with react-intl. Unit tests use *.unit.test.ts. Avoid em dashes in new prose. Preserve existing work.

Use root scripts: npm run typecheck, npm run lint, npm run test:format, npm test, npm run build, npm run check:edge, npm run test:db, npm run test:e2e and npm run test:browser. The database test uses only the disposable local prisme_test database. Do not deploy or enable real sources as part of tests. Start instructions and deployment prerequisites are in README.md and docs/operations.md.

The legacy archives/Python/, archives/monitoring/ and archives/Website/Dockerfile are outside the active architecture. Client code receives only public Supabase configuration. Administrative uploads require a verified Supabase session and an administrator membership checked server-side; imports pass the same publication controls as collected sources.

For every coding change, use a work branch, open a pull request targeting main, run the relevant checks, then merge the PR into main when checks pass. The user has authorized this workflow. Do not push coding changes directly to main.
