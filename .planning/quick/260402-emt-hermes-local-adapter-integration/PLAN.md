---
type: quick
id: 260402-emt
description: Commit hermes_local adapter integration work
status: executing
---

# Quick Task: hermes_local Adapter Integration

## Goal
Commit all changes from the hermes_local adapter integration session: adapter upgrade, UI components, server registration, and supporting fixes.

## Tasks

- [x] Task 1: Stage and commit all hermes_local integration files

## Files Changed

### Server
- `server/package.json` -- hermes-paperclip-adapter 0.1.1 -> 0.3.0
- `server/src/adapters/registry.ts` -- Added hermes imports, hermesLocalAdapter, listHermesModels()
- `server/src/app.ts` -- Added Cache-Control: no-store for sw.js
- `packages/adapter-utils/src/types.ts` -- Added detectModel to ServerAdapterModule

### UI
- `ui/src/adapters/hermes-local/index.ts` -- NEW: Hermes UI adapter module
- `ui/src/adapters/hermes-local/config-fields.tsx` -- NEW: Model dropdown, profile, provider, max turns
- `ui/src/adapters/registry.ts` -- Registered hermesLocalUIAdapter
- `ui/src/components/AgentConfigForm.tsx` -- Added hermes_local to isLocal + ENABLED_ADAPTER_TYPES
- `ui/src/components/agent-config-primitives.tsx` -- Added lmstudio_direct + hermes_local labels
- `ui/public/sw.js` -- Bumped cache version v2->v3, skip caching hashed assets

### Root
- `package.json` -- Added hermes-paperclip-adapter@0.3.0 workspace dependency
- `pnpm-lock.yaml` -- Updated lockfile

### Scripts
- `scripts/evaluate-overnight.sh` -- NEW: Overnight evaluation comparison script

### Planning
- `.planning/baselines/` -- Captured baseline run data
- `.planning/debug/hermes-routes-openrouter.md` -- Debug investigation notes
