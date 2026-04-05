---
created: 2026-04-04T00:24:23Z
completed: 2026-04-04T01:06:38Z
status: done
title: Switch Hermes agents to Qwen3.5-27B-8bit
area: server
files:
  - /Users/jasoneveraert/Projects/paperclip/server/src/adapters/registry.ts
  - /Users/jasoneveraert/Projects/paperclip/.planning/phases/17-hermes-adapter-migration-switch-all-moneydaruma-and-everaert-family-agents-to-hermes-local-with-per-agent-isolated-profiles/17-02-SUMMARY.md
  - /Users/jasoneveraert/.hermes/config.yaml
---

## Problem

Phase 17 migrated all MoneyDaruma and Everaert Family Paperclip agents to `hermes_local`, but the migration hard-coded each agent's `adapterConfig.model` to `qwen3.5-27b`.

The local Hermes client has since been switched to `Qwen3.5-27B-8bit` at `http://127.0.0.1:8000/v1`. Hermes global config now points at the new backend, but the Paperclip adapter still passes `-m <adapterConfig.model>` on every run, so the agents remain pinned to the old model name unless their Paperclip configs are updated.

The previous `/gsd:add-todo` attempt created the `pending/` directory but did not actually save a tracked todo file.

The missing nuance was Hermes's two-tier runtime setup: Paperclip stores the model in the agent record, but the actual provider/base URL is also pinned in each agent's profile-local `HERMES_HOME/config.yaml`.

## Solution

Start the local Paperclip server, query all migrated `hermes_local` agents, and PATCH each affected agent record so `adapterConfig.model` becomes `Qwen3.5-27B-8bit` while preserving `provider=auto`, `HERMES_HOME`, instruction bundle settings, and working directories.

Verify the updated configs via the API. If the Hermes model picker still relies on the hard-coded `localhost:1234` endpoint, note or fix that separately so the UI matches runtime behavior.

## Outcome

Completed via the live local Paperclip API:

- Patched 22 `hermes_local` agents across RenAI, MoneyDaruma, and Everaert Family
- Updated `adapterConfig.model` from `qwen3.5-27b` to `Qwen3.5-27B-8bit`
- Verified zero remaining live Hermes agents on the old model string
- Updated all 22 profile-local Hermes `config.yaml` files to point to `http://127.0.0.1:8000/v1`
- Recorded the two-tier Paperclip/Hermes configuration rule in `.planning/PROJECT.md`

Exact runtime config change applied:

- Paperclip DB:
  `adapterConfig.model = Qwen3.5-27B-8bit`
- Hermes profile config:
  `model.default = Qwen3.5-27B-8bit`
- Hermes profile config:
  `model.provider = custom`
- Hermes profile config:
  `model.base_url = http://127.0.0.1:8000/v1`
- Previous runtime target replaced:
  `qwen3.5-27b` on `http://localhost:1234/v1`
