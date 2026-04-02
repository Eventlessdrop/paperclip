---
type: quick-summary
id: 260402-emt
status: complete
---

# Summary: hermes_local Adapter Integration

## What Was Done

### Infrastructure Setup
- Installed Phantom (Docker, localhost:3200) -- future premium execution layer
- Migrated OpenClaw from native Homebrew to Docker container (localhost:18789)
- Installed Hermes Agent v0.6.0 (native CLI at ~/.local/bin/hermes)
- Downloaded Hermes-4.3-36B Q8_0 (38.42 GB) to LM Studio
- Created 11 Hermes profiles (7 RenAI + 4 MoneyDaruma) with isolated SOUL.md, memory, skills

### Paperclip Code Changes (committed 17b4bdfa)
- Upgraded hermes-paperclip-adapter 0.1.1 -> 0.3.0 in server/package.json
- Added hermes imports + hermesLocalAdapter + listHermesModels() to server/src/adapters/registry.ts
- Added detectModel field to ServerAdapterModule type in packages/adapter-utils/src/types.ts
- Created UI adapter: ui/src/adapters/hermes-local/ (model dropdown, profile selector, provider, max turns)
- Registered hermesLocalUIAdapter in ui/src/adapters/registry.ts
- Added hermes_local to isLocal + ENABLED_ADAPTER_TYPES in AgentConfigForm.tsx
- Added lmstudio_direct + hermes_local + hermes_local labels in agent-config-primitives.tsx
- Bumped service worker cache v2->v3, added no-store header for sw.js
- Created scripts/evaluate-overnight.sh for run comparison

### Agent Configuration
- All 7 RenAI agents switched to hermes_local adapter
- Each agent has isolated HERMES_HOME profile
- Model: hermes-4.3-36b, Provider: auto, Timeout: 1800s
- 11 SOUL.md files written (unique personality per agent)
- 7 TOOLS.md files written (role-specific tool documentation)

### Bug Fixes
1. Adapter v0.1.1 passed --provider auto explicitly (v0.3.0 skips it)
2. Adapter reads ctx.agent.adapterConfig instead of ctx.config (patched node_modules line 247)
3. OPENAI_API_KEY in Paperclip .env leaked to Hermes child process triggering OpenRouter
4. OPENAI_API_KEY set to "placeholder" in ~/.hermes/.env to avoid OpenRouter routing
5. Custom provider re-registered via hermes model -> Custom endpoint -> localhost:1234
6. HERMES_STREAM_READ_TIMEOUT=300 added to all profile .env files
7. Profile configs synced with working global config

### Documentation (Obsidian Vault 2026-04/)
- framework-comparison-phantom-openclaw.md
- paperclip-phantom-architecture-vision.md
- hermes-agent-research.md
- paperclip-framework-comparison-for-autonomous-agents.md
- claire-vo-openclaw-insights-for-paperclip.md
- jesse-jana-openclaw-insights-for-paperclip.md
- hermes-local-setup-guide.md
- hermes-research-and-three-way-comparison.md
- paperclip-agent-optimization-for-hermes.md

### Other Fixes
- NoteClient publish-note.py: fixed agent instructions to use venv Python path
- OpenClaw config: changed base_url to host.docker.internal for Docker networking

## Known Issues
- node_modules patch (execute.js line 247: ctx.config) will be lost on pnpm install
- Hermes "preparing terminal" appears per tool call -- investigate if it's re-initializing or just logging
- Prompt cache limited to 8GB default -- all 6 agents may not fit simultaneously
- Q8 model slow on prefill (~60-90s for 18K tokens cold)

## LM Studio Settings
- Temperature: 0.6, Top K: 20, Top P: 0.95
- Max Concurrent Predictions: 1
- Eval Batch Size: 8192
- Flash Attention: ON, K/V Cache: Q8_0
- Context Length: 131072
