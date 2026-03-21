# External Integrations

**Analysis Date:** 2026-03-21

## APIs & External Services

**LLM Adapters:**
- Claude (Anthropic) - `@paperclipai/adapter-claude-local` (local execution)
- Codex - `@paperclipai/adapter-codex-local` (local execution)
- Cursor - `@paperclipai/adapter-cursor-local` (local execution)
- Gemini (Google) - `@paperclipai/adapter-gemini-local` (local execution)
- LMStudio - `@paperclipai/adapter-lmstudio-direct` (remote HTTP endpoint)
- OpenCode - `@paperclipai/adapter-opencode-local` (local execution)
- Pi - `@paperclipai/adapter-pi-local` (local execution)
- OpenClaw - `@paperclipai/adapter-openclaw-gateway` (gateway-based)

**Note:** All adapters are pluggable via configuration. "Direct" and "gateway" adapters make HTTP calls to external services; "local" adapters execute within the Paperclip process.

## Data Storage

**Databases:**
- PostgreSQL 3.4.x (primary)
  - Connection: `DATABASE_URL` env var or config file
  - Client: postgres 3.4.5 (native driver) or embedded-postgres 18.1.0-beta.16
  - ORM: Drizzle ORM 0.38.4 (type-safe queries and migrations)

**File Storage:**
- Local filesystem (default): `~/.paperclip/storage/`
  - Provider: `local_disk` (default)
  - Base directory: `PAPERCLIP_STORAGE_LOCAL_DIR` env var or config
- AWS S3 (optional):
  - Provider: `s3`
  - SDK: @aws-sdk/client-s3 3.888.0
  - Configuration: `PAPERCLIP_STORAGE_S3_BUCKET`, `PAPERCLIP_STORAGE_S3_REGION`, `PAPERCLIP_STORAGE_S3_ENDPOINT` (optional for S3-compatible services), `PAPERCLIP_STORAGE_S3_PREFIX`, `PAPERCLIP_STORAGE_S3_FORCE_PATH_STYLE`

**Caching:**
- None (stateless request-response)

## Authentication & Identity

**Auth Provider:**
- better-auth 1.4.18 (custom/self-hosted)
  - Implementation: Email/password authentication with JWT sessions
  - Database tables: `authUsers`, `authSessions`, `authAccounts`, `authVerifications`
  - Drizzle adapter integration: Tables in `@paperclipai/db`
  - Secret: `BETTER_AUTH_SECRET` or `PAPERCLIP_AGENT_JWT_SECRET` env vars (fallback to "paperclip-dev-secret")
  - Base URL: `PAPERCLIP_AUTH_PUBLIC_BASE_URL`, `BETTER_AUTH_BASE_URL`, or auto-detected
  - Trusted origins: Configuration per deployment mode and allowed hostnames
  - Cookies: Secure by default; HTTP-only mode available via `PAPERCLIP_PUBLIC_URL` detection
  - Sign-up: Can be disabled per `PAPERCLIP_AUTH_DISABLE_SIGN_UP`

**Session Management:**
- JWT-based sessions via better-auth
- Session endpoint: `GET /api/auth/get-session`
- Session structure: `{ session: { id, userId }, user: { id, email, name } }`

**API Keys:**
- Agent API keys for programmatic access
- Storage: `agentApiKeys` table in database
- Hashing: SHA256 bearer token hashing for WebSocket auth

## Monitoring & Observability

**Error Tracking:**
- None (built-in logging only)

**Logs:**
- Pino 9.6.0 with structured logging
- pino-http 10.4.0 for HTTP request/response logging
- pino-pretty 13.1.3 for development-friendly formatting
- Log levels: Configured via logger middleware in `server/src/middleware/logger.ts`
- Redaction: Sensitive data redaction configured in log serializers

**Request Tracing:**
- HTTP middleware logs all requests
- WebSocket connections logged with auth context

## CI/CD & Deployment

**Hosting:**
- Self-hosted deployment (Docker recommended)
- Docker Compose support available
- Embedded PostgreSQL option for simplified local development

**CI Pipeline:**
- GitHub Actions (implied by repo structure)
- Release scripts: `scripts/release.sh`, `scripts/release-canary.sh`, `scripts/release-stable.sh`
- NPM publishing: `scripts/build-npm.sh`
- Smoke tests: Pre-release validation scripts

## Environment Configuration

**Required env vars:**
- `DATABASE_URL` - PostgreSQL connection string (or embedded fallback)

**Common env vars:**
- `PORT` - Server port (default: 3100)
- `SERVE_UI` - Serve built UI from server (default: false, use Vite dev server)
- `BETTER_AUTH_SECRET` - JWT signing key
- `PAPERCLIP_PUBLIC_URL` - Public-facing URL for auth cookies and redirects
- `PAPERCLIP_AUTH_DISABLE_SIGN_UP` - Disable user registration (default: false)
- `PAPERCLIP_DEPLOYMENT_MODE` - `local_trusted` or `authenticated` (default: local_trusted)
- `PAPERCLIP_DEPLOYMENT_EXPOSURE` - `private` or public (restricted by mode)
- `PAPERCLIP_STORAGE_PROVIDER` - `local_disk` or `s3`
- `PAPERCLIP_STORAGE_LOCAL_DIR` - Local storage base directory
- `PAPERCLIP_STORAGE_S3_*` - S3 configuration (bucket, region, endpoint, prefix, force-path-style)
- `PAPERCLIP_SECRETS_PROVIDER` - `local_encrypted` (default) or other providers
- `PAPERCLIP_SECRETS_STRICT_MODE` - Enforce secret provider requirements
- `PAPERCLIP_DB_BACKUP_ENABLED` - Enable automatic database backups (default: true)
- `PAPERCLIP_MIGRATION_PROMPT` - `never` or prompt user for pending migrations
- `PAPERCLIP_MIGRATION_AUTO_APPLY` - Auto-apply pending migrations on dev startup
- `PAPERCLIP_ALLOWED_HOSTNAMES` - Comma-separated list for hostname validation

**Secrets location:**
- Environment variables (primary)
- `.env` file in working directory or `~/.paperclip/.env` (secondary)
- Docker secrets via Docker MCP for remote deployments

## Webhooks & Callbacks

**Incoming:**
- Plugin event listeners (internal message queue, not HTTP)
- WebSocket upgrade for live events at `GET /api/companies/{id}/events/ws`
  - Bearer token auth required
  - Authenticated via agent API keys or user sessions
  - Real-time company events subscription

**Outgoing:**
- None detected (no third-party webhook calls)

## Plugin System

**Architecture:**
- Plugin SDK: `@paperclipai/plugin-sdk` (public stable API)
- Plugins can be loaded from local directory (configurable via `DEFAULT_LOCAL_PLUGIN_DIR`)
- Worker-based plugin execution (separate processes)
- UI bridge for plugin components in React UI
- Job scheduling system for background tasks
- Event bus for inter-plugin communication

**Plugin Files:**
- Plugins loaded via plugin-loader service: `server/src/services/plugin-loader.ts`
- Plugin worker manager: `server/src/services/plugin-worker-manager.ts`
- Plugin job scheduler: `server/src/services/plugin-job-scheduler.ts`
- Plugin tool dispatcher: `server/src/services/plugin-tool-dispatcher.ts`
- Plugin lifecycle manager: `server/src/services/plugin-lifecycle.ts`

## Real-Time Communication

**WebSocket Server:**
- WebSocket implementation: `ws` 8.19.0
- Setup: `server/src/realtime/live-events-ws.ts`
- Live events subscription: Company-scoped event streaming
- Authentication: Agent API keys or user sessions (bearer token)
- Heartbeat/ping-pong: Connection keep-alive mechanism

## Skill Injection

**Claude-based Adapters Only:**
- Skill injection works for: `claude_local`, `codex_local`, `cursor`
- Not supported for: `lmstudio_direct` (remote execution limitation)
- Skills loaded from per-project directories (e.g., `~/Projects/renai/agents/ceo/TOOLS.md`)
- Injected into agent context during heartbeat execution

---

*Integration audit: 2026-03-21*
