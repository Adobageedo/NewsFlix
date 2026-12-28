# CLAUDE.md

Newable is an energy provider for the tertiary sector. This repository is the **customer portal**.

## Project Board

Tasks are tracked on a Notion board: https://app.notion.com/p/3b19f712b89a80f2b12ffc8d6c4de423?v=3b19f712b89a802eb152000c1201ca10

Read and update it through the Notion MCP (`mcp__claude_ai_Notion__*` tools, `mcp__Notion__*` on Claude Desktop). Its data source (stable) is `collection://3b19f712-b89a-80ac-a0ad-000bcc90eed2`: to list tasks by status, query it directly with `notion-query-data-sources`. Do **not** `notion-fetch` the board page first.

A `rate_limited` answer (parallel runs share the limit) means waiting the `retry_after_seconds` it gives, then retrying once. Never drop the call it was for.

## Workflow Commands

Slash commands drive the feature workflow, each moving the Notion task to its next status:

- `/spec` (developers, Claude Code) or `/design` (product owners, Claude Desktop, in French): write the spec. The two are twins that leave the task in `To Plan`: keep them in sync when you change a shared convention.
- `/plan`: write the technical strategy.
- `/implement`: implement the feature and open a PR.
- `/deliver`: run `/spec`, `/plan` and `/implement` back to back on one small task, in a single session.
- `/validate` (product owners, Claude Desktop, in French): check a merged task on preprod and move it to `To Release`.
- `/cleanup`: remove the worktrees whose PR is merged.
- `/retro`: read the session transcripts of last week's released tasks and propose workflow edits for the problems that recur.

Two skills fire on their own: read `migration` before creating a file under `backend/src/db/migrations/`, and `backend-route` before adding or refactoring a file under `backend/src/api/` or `backend/src/jobs/`.

## Git Worktrees

Developers use a **bare repo + worktrees** layout (product owners on `/design` work on a plain clone):

```
customer-portal/
├── .bare/                       # bare git dir (no working tree)
├── main/                        # primary worktree, tracks `main`
└── <ticket>-short-description/  # one worktree per branch, named after it
```

**Never implement a feature directly in the `main` worktree.** The branch and its worktree directory carry exactly the same name, with no `feature/` or other prefix.

```bash
# from the main worktree
git pull --ff-only
git worktree add ../$TICKET_ID-short-description -b $TICKET_ID-short-description main
cd ../$TICKET_ID-short-description
pnpm install                          # each worktree has its own node_modules
code customer-portal.code-workspace   # always the workspace file, never `code .`
```

Remove a worktree once its PR is merged: `git worktree remove ../<dir>`.

## Browser

Test in the browser on the local frontend (`pnpm nx run frontend:dev`, http://localhost:5173), on its demo mode when a check needs no backend (`pnpm nx run frontend:dev --mode=demo --port=5180`, the backend's own routes over an in-browser database, signed in as the visitor, see [frontend/CLAUDE.md](frontend/CLAUDE.md) → **Demo mode**), or on preprod (`app-preprod.newable.energy`) or prod (`app.newable.energy`) when you don't need unmerged changes. Browser automation burns a lot of tokens: use it wisely.

After moving or renaming a frontend file while the dev server runs, `touch` the files that import it: Vite keeps the old resolved path, and the page reloads in a loop on `Failed to fetch dynamically imported module`.

## Subagents & Context Hygiene

Keep the main thread's context lean so long sessions survive:

- **Don't speculatively load tool schemas.** Deferred tools (Notion, Chrome, context7, Task tools) are large. Only `ToolSearch` for a schema immediately before the call that needs it. Never pre-load "just in case", on the main thread or when briefing subagents.
- **Delegate broad reads to subagents.** For sweeps across many files, use an `Explore`/investigator subagent and keep only its summary; don't `Read` file dumps into the main context.

## Commands

Run package scripts through Nx: these from the root, or `pnpm nx run <project>:<target>` (`backend:test-api`, `frontend:dev`, `types:test`; short names work even though `nx show projects` lists `@newable-customer-portal/*`) for one project, never the script from its directory. Nx's `^build` rebuilds the shared packages first.

```bash
pnpm format        # Format everything
pnpm test          # All checks: type + format + lint + unit
pnpm test-type     # TypeScript only
pnpm test-linter   # ESLint only
pnpm test-format   # Prettier check only
pnpm test-unit     # Vitest unit tests only
pnpm build         # Build all packages (Nx builds `packages/*` first)
```

Developers' shells alias `mv`/`rm` to their interactive `-i` forms, alias `cp` to a `cpi` wrapper that prompts even with `-f`, and set `noclobber`. In commands you run, use `mv -f` / `rm -f`, `command cp -f` and `>|`: a prompt nobody answers hangs the command or, for `cp`, silently skips the copy (a case-only rename on macOS always prompts).

The shell is zsh, so an unquoted `$VAR` holding a file list is not split into words, and `grep` is `ugrep`, which ignores `-Z`. To run a command over several files, pipe the list into `while IFS= read -r f; do …; done`.

macOS `sed` has no `\b` and fails silently on it: for a word-bounded rename, use `perl -pi -e 's/\bold\b/new/g'`.

## Architecture

A pnpm workspaces + Nx monorepo, running on **Scaleway** (`fr-par`):

- **`frontend/`**: React 19 SPA (Vite + Tailwind 4 + shadcn/ui), hosted on Object Storage. See [frontend/CLAUDE.md](frontend/CLAUDE.md).
- **`backend/`**: the API and the jobs worker, two Serverless Containers provisioned with Terraform. See [backend/CLAUDE.md](backend/CLAUDE.md).
- **`packages/types/`**: Shared schemas, types, and constants, imported as `@newable-customer-portal/types`. Re-exports the two packages below. The frontend and backend read its `.build/`, not its sources.
- **`packages/enedis-utils/`**: Enedis payloads (C68, R63, R64) and the pricing and invoicing code, agnostic of the backend.
- **`packages/utils/`**: Units, timezone and common date schemas.

Three environments: `dev`, `preprod`, `prod`. CI deploys **preprod** on merge to `main` and **prod** on a published GitHub release.

Credentials never live in the repo. A deployed stage's third-party secrets live only in Scaleway Secret Manager, filled in by a human: never put one in a file, and never ask CI for one. The one exception is a credential the deploy itself uses: the Scaleway keys and `SENTRY_AUTH_TOKEN` (source map upload) are GitHub Environment secrets. Public client keys (the Mapbox token, the Sentry DSN) are not secrets and sit in the committed `frontend/.env.<stage>`.

## Code Style

Follow [CODING_STANDARDS.md](CODING_STANDARDS.md): read it before writing code. Formatting is Prettier's job: run `pnpm format`.

Unit test files are named `*.unit.test.ts`.

### Prose

No em dashes in anything we write: markdown docs, skill prompts, JSDoc, code comments, UI copy, commit messages and PR descriptions. Use a colon, a comma, parentheses, or a new sentence instead. En dashes stay fine for numeric ranges (`2-3 lines`). Quoting a string that exists elsewhere (a dashboard title, an error message, a third-party label) stays verbatim: put it in a code span rather than rewriting it.

## PR Convention

PR titles must follow [Conventional Commits](https://www.conventionalcommits.org/). The title type determines the semver bump through the release-drafter categories (see [.github/release-drafter.yml](.github/release-drafter.yml)), and [.github/workflows/label-pr.yml](.github/workflows/label-pr.yml) fails a PR whose title matches none.

Only the types listed there are valid. In particular use `feature:` (NOT `feat:`, which fails the check):

- **patch**: `fix`, `deps`, `docs`, `perf`, `revert`, `style(s)`, `security`, `type(s)`, `chore`, `misc`, `ci`, `cd`, `build`, `test(s)`, `internal`
- **minor**: `feature`, `new`, `update`
- **major**: `release`, `break`, `breaking`, or any type with `!` (`fix!: ...`)
