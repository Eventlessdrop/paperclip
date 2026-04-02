# Next Session: Hermes Agent Overnight Audit + Performance Investigation

## Priority 1: Audit Overnight Run Results

```bash
# Run evaluation script
bash scripts/evaluate-overnight.sh

# Check Hermes memory accumulation per profile
for p in ren-ceo ren-cos ren-cmo ren-cw ren-cd ren-fe; do
  echo "=== $p ==="
  wc -c ~/.hermes/profiles/$p/memories/MEMORY.md 2>/dev/null
  wc -c ~/.hermes/profiles/$p/memories/USER.md 2>/dev/null
  ls ~/.hermes/profiles/$p/sessions/ 2>/dev/null | wc -l
  ls ~/.hermes/profiles/$p/skills/ 2>/dev/null | wc -l
done
```

Questions to answer:
- Did agents complete full task cycles (not just first response)?
- Did MEMORY.md grow? (learning loop working)
- Were skills auto-generated?
- How many runs succeeded vs failed?
- Average run duration?
- Did any agents get stuck or cut off prematurely?

## Priority 2: Hermes Terminal Re-initialization Investigation

### The Problem
Within a SINGLE heartbeat run, Hermes shows "preparing terminal" before EVERY tool call. This suggests it may be re-initializing the terminal sandbox per tool call instead of reusing it. Combined with LLM prefill per turn (conversation grows each turn), this makes hermes_local significantly slower than lmstudio_direct.

### What to Investigate
1. Read Hermes Agent source: ~/.hermes/hermes-agent/tools/ -- find the terminal tool implementation
2. Check: does "preparing terminal" mean creating a new shell, or just logging before reuse?
3. Measure: time spent on terminal init vs LLM inference per tool call
4. Compare: run the same task via lmstudio_direct vs hermes_local, time both
5. Check Hermes config: is there a persistent_shell or reuse_terminal setting?
   - ~/.hermes/config.yaml has `persistent_shell: true` -- verify it works through Paperclip
6. Check: does the -Q (quiet) flag or Paperclip spawning mode affect terminal reuse?

### The Real Question
Is the overhead from Hermes (Python process + terminal init + per-turn prefill growth) worth the self-improvement benefits (memory, skills, learning) compared to lmstudio_direct's direct HTTP speed?

### Possible Outcomes
A. "preparing terminal" is just a log message, actual shell is reused -> overhead is minimal
B. Terminal IS re-initialized per call -> look for config to enable persistent_shell
C. Overhead is inherent to the Hermes architecture -> consider hybrid: lmstudio_direct for speed-critical, hermes_local for learning-critical

## Priority 3: Permanent Fix for node_modules Patch

The ctx.config fix at execute.js line 247 will be lost on pnpm install:
```javascript
// Current (patched):
const config = (ctx.config ?? ctx.agent?.adapterConfig ?? {});
// Original (buggy):
const config = (ctx.agent?.adapterConfig ?? {});
```

Options:
1. Use pnpm patch to make it permanent
2. File issue on github.com/NousResearch/hermes-paperclip-adapter
3. Fork the adapter into the workspace

## Priority 4: Configure OpenClaw Docker for hermes-4.3-36b

OpenClaw is running in Docker (localhost:18789) but still configured for qwen3.5-27b.
Update ~/.openclaw/openclaw.json to use hermes-4.3-36b as primary model.

## Priority 5: Ghost/Zombie Run Prevention

Multiple runs got stuck as "running" with no LM Studio activity (ghost runs).
Investigate why Paperclip doesn't detect when the hermes child process dies.
The orphan reaper should catch these on restart but they block new runs during the session.

## Context From This Session

### Architecture
```
Paperclip (orchestration, localhost:3100)
  -> hermes_local adapter v0.3.0
    -> spawns: hermes chat -m hermes-4.3-36b -Q -q "task..."
    -> HERMES_HOME=/Users/jasoneveraert/.hermes/profiles/{agent}
    -> Hermes CLI loads profile SOUL.md, memory, skills
    -> Calls LM Studio (localhost:1234)
    -> Hermes-4.3-36B Q8 processes request
    -> Multi-turn tool loop (terminal, file, memory)
    -> Results flow back to Paperclip
```

### Key Files
- server/src/adapters/registry.ts -- hermes adapter registration + listHermesModels
- ui/src/adapters/hermes-local/ -- UI components (model dropdown, profile field)
- ~/.hermes/profiles/ren-*/ -- per-agent isolated profiles
- ~/.hermes/config.yaml -- global hermes config (provider: "Local (localhost:1234)")
- ~/.hermes/.env -- OPENAI_API_KEY=placeholder, HERMES_STREAM_READ_TIMEOUT=300
- scripts/evaluate-overnight.sh -- run comparison script
- node_modules/hermes-paperclip-adapter/dist/server/execute.js:247 -- PATCHED (ctx.config fix)

### Commit
17b4bdfa -- "feat: hermes_local adapter integration with LM Studio"
