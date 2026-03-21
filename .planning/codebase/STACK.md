# Technology Stack

**Analysis Date:** 2026-03-21

## Languages

**Primary:**
- TypeScript 5.7.3 - All source code (server, UI, CLI, adapters, plugins, database)
- JavaScript (Node.js) - Runtime and tooling

**Secondary:**
- HTML/CSS (Tailwind CSS 4.x for UI styling)
- SQL - PostgreSQL database queries via Drizzle ORM

## Runtime

**Environment:**
- Node.js 20+ (required)

**Package Manager:**
- pnpm 9.15.4
- Lockfile: `pnpm-lock.yaml` (v9.0, auto-install-peers enabled)

## Frameworks

**Core:**
- Express 5.1.0 - Backend HTTP server and API routing
- React 19.2.4 - Frontend UI framework
- Vite 6.4.1 - UI build tool and dev server

**Database:**
- Drizzle ORM 0.38.4 - Type-safe SQL query builder and migrations
- PostgreSQL (native or embedded-postgres 18.1.0-beta.16)
- postgres 3.4.5 - PostgreSQL client library

**UI Components & Styling:**
- Tailwind CSS 4.1.18 - Utility-first CSS framework
- @tailwindcss/vite 4.1.18 - Vite integration
- @tailwindcss/typography 0.5.19 - Rich text styling
- Radix UI 1.4.3 - Accessible component primitives
- Lucide React 0.574.0 - Icon library
- cmdk 1.1.1 - Command palette UI

**Frontend Libraries:**
- React Router DOM 7.13.0 - Client-side routing
- TanStack Query 5.90.21 - Server state management
- @dnd-kit (core 6.3.1, sortable 10.0.0) - Drag-and-drop functionality
- react-markdown 10.1.0 - Markdown rendering
- remark-gfm 4.0.1 - GitHub Flavored Markdown
- @mdxeditor/editor 3.52.4 - Rich markdown editor

**Authentication:**
- better-auth 1.4.18 - Email/password auth with Drizzle adapter
- Drizzle adapter for better-auth - Database integration

**Testing:**
- Vitest 3.0.5+ - Unit test runner
- @playwright/test 1.58.2 - E2E testing
- Supertest 7.2.2 - HTTP assertion library
- JSDOM 28.1.0 - DOM environment for unit tests

**Build/Dev:**
- TypeScript 5.7.3 - Compilation and type checking
- tsx 4.19.2+ - TypeScript execution for development and scripts
- esbuild 0.27.3 - JavaScript bundler (CLI build)
- tsc - TypeScript compiler
- drizzle-kit 0.31.9 - Migration and schema generation

## Key Dependencies

**Critical:**
- `@paperclipai/db` (workspace) - Database schema, migrations, seeders
- `@paperclipai/shared` (workspace) - Shared types and validators (exports via `index.ts`)
- `@paperclipai/adapter-*` (workspace) - LLM adapters (claude-local, lmstudio-direct, gemini-local, codex-local, cursor-local, openclaw-gateway, opencode-local, pi-local)
- `@paperclipai/plugin-sdk` (workspace) - Plugin framework and public API
- `@paperclipai/adapter-utils` (workspace) - Shared adapter utilities

**Infrastructure:**
- `@aws-sdk/client-s3` 3.888.0 - S3 file storage support
- `ws` 8.19.0 - WebSocket server (live events)
- `multer` 2.0.2 - File upload handling
- `dompurify` 3.3.2 - HTML sanitization
- `sharp` 0.34.5 - Image processing

**Utilities:**
- `zod` 3.24.2+ - Schema validation
- `ajv` 8.18.0 - JSON schema validation
- `ajv-formats` 3.0.1 - AJV format extensions
- `dotenv` 17.0.1 - Environment variable loading
- `pino` 9.6.0 - Structured logging
- `pino-http` 10.4.0 - HTTP request logging
- `pino-pretty` 13.1.3 - Pretty-printed logs
- `chokidar` 4.0.3 - File watching
- `detect-port` 2.1.0 - Available port detection
- `open` 11.0.0 - Open URLs in browser
- `commander` 13.1.0 - CLI argument parsing
- `@clack/prompts` 0.10.0 - Interactive CLI prompts
- `picocolors` 1.1.1 - Terminal color output
- `class-variance-authority` 0.7.1 - Component variant generation
- `clsx` 2.1.1 - Conditional CSS class merging
- `tailwind-merge` 3.4.1 - Tailwind class merging
- `mermaid` 11.12.0 - Diagram rendering

**Development:**
- `cross-env` 10.1.0 - Cross-platform environment variables
- `hermes-paperclip-adapter` 0.1.1 - Custom adapter

## Configuration

**Environment:**
- `.env` file (local development, see `.env.example`)
- `PAPERCLIP_ENV_FILE_PATH` - Loads from `~/.paperclip/.env` if not in cwd
- Environment overrides file config with `override: false` (env is secondary)

**Key Configuration Files:**
- `package.json` - Root workspace and per-package configs
- `tsconfig.json` - TypeScript project references
- `tsconfig.base.json` - Shared TypeScript base config
- `vitest.config.ts` - Unit test configuration (root and per-package)
- `vite.config.ts` - UI build and dev server config (`ui/`)
- `drizzle.config.ts` - Database schema and migration config (`packages/db/`)
- `playwright.config.ts` - E2E test configuration (in `tests/e2e/` and `tests/release-smoke/`)
- `.npmrc` - pnpm auto-install-peers enabled

## Platform Requirements

**Development:**
- Node.js >= 20
- pnpm 9.15.4
- PostgreSQL (local or embedded via embedded-postgres)
- macOS/Linux/Windows with bash/zsh shell support

**Production:**
- Deployment: Docker (docker-compose support)
- Express.js on Node.js 20+
- PostgreSQL or compatible database
- Optional: AWS S3 for file storage (defaults to local disk)

## Storage & Persistence

**Database:**
- PostgreSQL (embedded or external)
- Embedded PostgreSQL data directory: `~/.paperclip/db` (configurable via `PAPERCLIP_STORAGE_LOCAL_DIR`)

**File Storage:**
- Default: Local disk (`~/.paperclip/storage/`)
- Optional: AWS S3 (bucket, region, endpoint configurable)

**Secrets:**
- Default: Local encrypted (`local_encrypted`)
- Alternative: Custom secret providers via `PAPERCLIP_SECRETS_PROVIDER`

**Backup:**
- Database backup enabled by default (hourly, 7-day retention)
- Backup directory: `~/.paperclip/backups/`

## Scripts

**Development:**
```bash
pnpm dev              # Server + UI watch (scripts/dev-runner.mjs)
pnpm dev:server       # Server watch with auto-migration
pnpm dev:ui           # UI dev server on :5173
```

**Build:**
```bash
pnpm build            # Build all packages
pnpm typecheck        # Type check without emit
```

**Database:**
```bash
pnpm db:generate      # Generate migrations from schema changes
pnpm db:migrate       # Apply pending migrations
pnpm db:backup        # Backup database
```

**Testing:**
```bash
pnpm test             # Vitest watch mode
pnpm test:run         # Run all tests once
pnpm test:e2e         # Playwright E2E tests
pnpm test:e2e:headed  # E2E with browser UI
```

**CLI:**
```bash
pnpm paperclipai      # Run CLI tool (tsx wrapper)
```

---

*Stack analysis: 2026-03-21*
