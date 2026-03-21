# Paperclip -- AI Agent Orchestration Platform

Fork maintained on `local/jason` branch with extensions for proactive orchestration, self-improving agent learnings, and multi-company management.

## Commands

```bash
pnpm dev              # Server + UI in watch mode (scripts/dev-runner.mjs)
pnpm dev:server       # Server only (tsx watch, auto-applies migrations)
pnpm dev:ui           # UI only (Vite dev server)
pnpm build            # Build all packages
pnpm typecheck        # Typecheck all packages
pnpm test             # Vitest watch mode
pnpm test:run         # All tests once
pnpm db:generate      # Generate Drizzle migration from schema changes
pnpm db:migrate       # Apply pending migrations
pnpm db:backup        # Backup database
```

## Environment

```bash
cp .env.example .env
# Required: DATABASE_URL (default: postgres://paperclip:paperclip@localhost:5432/paperclip)
# Optional: PORT (default: 3100), SERVE_UI (default: false)
# Postgres must be running (docker compose up -d or native)
```

## Architecture

```
paperclip/
  packages/
    db/              # Drizzle schema, migrations, seed
    shared/          # Types, validators, constants (explicit re-exports in index.ts)
    adapter-utils/   # Shared adapter helpers
    adapters/        # Per-LLM adapters (claude-local, lmstudio-direct, codex-local, ...)
    plugins/         # Plugin SDK and examples
  server/            # Express API (routes, services, heartbeat engine)
  ui/                # React + Vite (TanStack Router + Query)
  cli/               # CLI tool (@paperclipai/cli)
  skills/            # Built-in Claude Code skills
  scripts/           # Dev runner, release, backup
  tests/             # E2E (Playwright)
  doc/               # Platform docs (spec, deployment, releasing)
```

## Testing

- Framework: Vitest (vitest.config.ts)
- Test projects: packages/db, packages/adapters/opencode-local, server, ui, cli
- Single test: `pnpm vitest run server/src/__tests__/specific.test.ts`
- E2E: `pnpm test:e2e` (Playwright, needs running server)

## Git

- Branch: `local/jason` (fork with local extensions)
- origin: github.com/Eventlessdrop/paperclip.git (fork)
- upstream: github.com/paperclipai/paperclip.git (official)
- Do not commit pnpm-lock.yaml in PRs (CI owns it)

## Key Concepts

- **Company** -- top-level container with its own agents, goals, issues, projects. Board approval gates govern high-impact decisions.
- **Agent** -- AI worker with role, adapter config, heartbeat schedule. Statuses: idle, running, paused, error, terminated.
- **Heartbeat** -- periodic wake cycle where agent checks for work, executes tasks, reports back.
- **Adapter** -- bridge between Paperclip and LLM provider (lmstudio_direct, claude_local, codex_local, gemini_local, etc.).
- **Goal** -- hierarchical objectives (company -> team). Issues link to goals.
- **Issue** -- unit of work assigned to an agent, linked to a goal and project.
- **Learnings** -- self-improving knowledge captured from agent runs, injected into future prompts (local/jason extension).

## Companies (localhost:3100)

Jason runs three companies as a learning gradient toward full AI autonomy:

| Company | Prefix | Agents | Adapter | Automation | Project Repo |
|---------|--------|--------|---------|------------|-------------|
| **Chocolate Finance Japan** | CHO | 7 (paused) | claude_local | Human-assisted | None (ops only) |
| **MoneyDaruma** | MON | 12 (idle) | lmstudio_direct | Human-in-the-loop | ~/Projects/MoneyDaruma/ |
| **RenAI** | REN | 6 (4 idle, 2 error) | lmstudio_direct | Fully autonomous | ~/Projects/renai/ |

**ChocFin:** Learning ground. Agents do operational work (ticket triage, status reports, knowledge lookups) backed by N8N workflows. Jason stays in the loop for all decisions.

**MoneyDaruma:** Scale a one-person side project. Agents handle code, content, outreach, customer service. Jason reviews before anything goes public. Near-term: Publer API for social posting, automated weekly newsletter.

**RenAI:** Test a 100% AI-run company. CEO agent plans goals, delegates issues, workers execute and ship. Zero human gates. LINE-based social skills coach for Japanese young adults.

Gradient: CHO (learn) -> MON (scale with approval) -> REN (full autonomy). Platform improvements benefit all three.

## Local Extensions (local/jason branch)

- Agent learnings system (self-improving knowledge in postgres, injected into prompts)
- Proactive heartbeat orchestration (CEO planning loop with goal tracking, issue delegation, gap analysis)
- Worker idle behaviors (agents find useful work when nothing assigned)
- goalId filter on issue list API
- Instructions tab in UI (shows agent HEARTBEAT.md, SOUL.md, TOOLS.md, AGENTS.md content)

## Documentation

Detailed docs in `doc/`:
- `DEVELOPING.md` -- dev setup, deployment modes, lockfile policy
- `SPEC.md` -- platform specification (company model, board governance, agents)
- `DATABASE.md` -- schema documentation
- `DOCKER.md` -- Docker deployment
- `RELEASING.md` -- release process
- `plugins/` -- plugin development

## Gotchas

- **adapterConfig PATCH replaces entire object** -- always fetch current config, merge changes, then PATCH the merged result
- **packages/shared uses explicit re-exports** in index.ts -- add new exports manually
- **Skill injection** only works for claude_local, codex_local, cursor -- not lmstudio_direct
- **Agent instruction files** live in per-project dirs (e.g., ~/Projects/renai/agents/ceo/HEARTBEAT.md), not in Paperclip
- **vitest.config.ts** lists test projects explicitly -- new packages must be added
- **Node >= 20, pnpm 9.15.4** (package.json)
