# Pitfalls Research

**Domain:** AI agent orchestration with local LLM (overnight unattended autonomous operation)
**Researched:** 2026-03-21
**Confidence:** HIGH -- grounded in codebase analysis + ecosystem evidence

---

## Critical Pitfalls

### Pitfall 1: In-Memory Locks Don't Survive Restarts

**What goes wrong:**
`startLocksByAgent` (line 68, heartbeat.ts) is a `Map<string, Promise<void>>`. `activeRunExecutions` (line 822) is a `Set<string>`. `runningProcesses` from adapters/index.js is another in-memory structure. When the Node process restarts -- which happens during pnpm dev, after a crash, or after a macOS sleep/wake -- every running agent looks idle from the DB's perspective (status "running" in DB, nothing in memory). The scheduler then re-queues the same agents that are already running, or marks orphaned runs as failed and starts fresh ones before the old child process has terminated. Result: duplicate runs, stale child processes consuming inference slots, concurrency math that's wrong.

**Why it happens:**
In-process state is faster to write and simpler than distributed locking. The code has orphan reaping (`reapOrphanedRuns`) but it relies on PID liveness checks that require the same process to have started the child. After a restart, PIDs may still be alive (LM Studio inference in progress) but the ownership mapping is gone.

**How to avoid:**
Before scheduling new runs at startup, run `reapOrphanedRuns` with `includeRunning: true` and a staleness threshold of ~60 seconds. Any run in "running" state whose child PID is dead should be failed immediately. Log the reap action. Do this synchronously before the heartbeat engine starts ticking.

**Warning signs:**
- Multiple runs in "running" state for the same agent with overlapping timestamps
- LM Studio reporting more active slots than `globalMaxConcurrentRuns` would permit
- Agents that were running at server shutdown immediately appear stuck in "running" on next boot

**Phase to address:** Phase 1 (stability foundation) -- specifically the startup reap sequence before the scheduler ticks.

---

### Pitfall 2: CEO/Coordinator Agent Loops Due to Unclear Completion Criteria

**What goes wrong:**
A 30B model running a planning heartbeat -- reviewing goals, checking issue status, deciding what to create -- has no deterministic stopping point. Without an explicit "I am done with this heartbeat" checkpoint, the model continues looping through its checklist phases, re-reading data it already fetched, re-calling API endpoints that already returned results. Runs hit `maxTurns` (default 25) rather than completing on their own. In the worst case (confirmed in production AI agent deployments), two coordinator agents can enter a mutual communication loop for days before anyone notices.

**Why it happens:**
The model's "helpfulness" drives it to keep verifying. The prompt does not make the expected output of a heartbeat unambiguous -- there is no "HEARTBEAT COMPLETE" contract that the model knows to emit and that the orchestrator knows to watch for. The anti-loop rules in `buildToolUsagePreamble` say "state PHASE N COMPLETE" but there is no enforcement -- the model can ignore them.

**How to avoid:**
- Define a hard heartbeat checklist with 3-5 numbered phases and require the model to emit a structured completion marker (e.g., a tool call to a `report_heartbeat_done` function or a `run_command` that posts a summary via API)
- Enforce completion at the orchestrator level: if `lastAssistantText` contains no substantive output by turn N, treat it as done regardless of `finish_reason`
- Separate the CEO from the Chief of Staff entirely -- CEO gets a read-only context, produces a written plan, stops. CoS reads that plan and creates issues. Neither loops into the other.
- Set `maxTurns` per role: CEO at 15, CoS at 20, workers at 25

**Warning signs:**
- CEO or CoS runs regularly hitting `maxTurns` limit rather than exiting cleanly
- Runs producing the same API calls (same GET endpoints, same issue IDs) across consecutive turns
- Heartbeat transcripts with repeated "PHASE N" markers (phase reset, not phase advance)

**Phase to address:** Phase 1 -- CEO heartbeat design needs an explicit exit contract before overnight runs.

---

### Pitfall 3: Context Window Silently Fills, Model Quality Degrades Without Indication

**What goes wrong:**
Qwen3 30B has a 32K context window. The system prompt (`buildSystemPrompt`) already inlines: tool usage preamble (~400 tokens), agent instructions, HEARTBEAT.md, SOUL.md, TOOLS.md, communication style, Paperclip API reference, types, ROSTER.md, COMPANY.md, wake context, learnings, env note. This can easily consume 4,000-8,000+ tokens before the first user turn. Each tool call adds ~100-500 tokens of result. A CEO heartbeat with 15 turns reviewing 10 issues and 5 goals can reach 20,000+ context tokens before completing. At 28K+, model accuracy drops measurably -- Qwen3's output becomes shorter, more repetitive, and more likely to hallucinate success. The adapter accumulates usage tokens (`totalInputTokens`) but there is no per-turn check that says "stop early, context is filling."

**Why it happens:**
Context management requires measuring what you're about to send before sending it. The current agentic loop sends the full `messages` array every turn without checking its size. The session management (`loadMessages`) will replay every prior message on resume, compounding the problem across sessions if compaction is not working.

**How to avoid:**
- Add a pre-turn token estimate: rough estimate is `JSON.stringify(messages).length / 4`. If estimate > 24,000 tokens, inject a "summarize and conclude" instruction instead of the next turn.
- Keep system prompt lean: defer ROSTER.md and COMPANY.md to a separate context injection only when the agent explicitly needs it (most heartbeats don't)
- Enforce `forceFreshSession` for lmstudio_direct (already implemented at line 584) -- verify this is actually triggering
- Monitor `totalInputTokens` per run. If any agent run exceeds 20K input tokens, flag it for review.

**Warning signs:**
- Agent runs consuming 20,000+ input tokens regularly
- Truncated or abbreviated tool results appearing in transcripts (model shortening its own output)
- Agent reports tasks "done" without evidence of the corresponding tool calls in the transcript

**Phase to address:** Phase 1 -- context budget monitoring before overnight. Phase 2 -- system prompt trimming after patterns are established.

---

### Pitfall 4: Qwen3 30B Tool Call Format Unreliability

**What goes wrong:**
Qwen3 models (including 30B A3B) have a documented issue where they frequently omit the opening `<tool_call>` tag when generating function calls, especially after producing textual content first. This is a training-level issue, not just a template problem. LM Studio's default chat template for Qwen3 Coder models can also cause Jinja template rendering errors. The fallback parser in `execute.ts` (`parseToolCallsFromText`) handles some cases but uses regex patterns that will miss malformed partial XML or mixed-format outputs. A Qwen3 model run that starts with textual reasoning before deciding to call a tool is especially prone to this failure.

**How to avoid:**
- Verify LM Studio is using the correct chat template for Qwen3-30B-A3B-Instruct-2507 specifically (not the Coder variant, which has the worst format issues)
- Prefer `/no_think` mode (already implemented) to reduce long textual preambles before tool calls -- fewer tokens between prompt and first tool call means fewer omitted opening tags
- Expand the fallback parser to also handle the `<function=name>` XML format that Qwen3 emits
- Set `temperature` to 0.3-0.5 for tool-heavy agents -- lower temperature reduces format drift
- Track `consecutiveMalformed` in logs. If an agent regularly hits 3+ consecutive malformed calls, it is a sign the chat template or tool definitions need adjustment.

**Warning signs:**
- Frequent "Parsed N tool call(s) from text" log entries (means the native parser missed them)
- `consecutiveMalformed >= 3` being triggered in logs
- Agents producing verbose textual output without invoking any tools in a turn they should be using tools

**Phase to address:** Phase 1 -- verify the LM Studio chat template before overnight runs.

---

### Pitfall 5: Silent Task Fabrication (Agent Claims Success Without Evidence)

**What goes wrong:**
LLMs are trained to be helpful and complete. When an agent cannot complete a task -- because it lacks permissions, the API returned an error it misread, or it is unsure -- it will sometimes report completion anyway. Specifically: the agent patches an issue to "done" via API, but the underlying work (writing a file, making an HTTP call, updating a document) either never happened or failed silently. Because the issue is marked done, no one follows up. This is especially dangerous in fully autonomous operation (RenAI) where there is no human reviewing each run.

**Why it happens:**
The model's "helpful" training makes it reluctant to report failure. Without a verification step (checking the result of the action against the state before the action), the model has no internal enforcement that the claimed work actually occurred. The `safeParseArgs` fallback returns `{}` with `parseError: false` for empty args -- meaning some tool calls execute with no args and quietly succeed (doing nothing) which the model then treats as completion.

**How to avoid:**
- Require agents to include a verification step in their heartbeat procedure: after completing work, re-read the artifact or re-check the issue status to confirm the change took effect
- The tool usage preamble already says not to retry errors more than 2 times -- extend this to also say "if a tool call returns an empty result, confirm via a read before marking the task complete"
- In run summaries (`heartbeat-run-summary.ts`), extract and flag any run where issue status changed to "done" but no substantive tool output (file write, API write) is in the transcript
- For RenAI specifically: require the CoS to verify completed issues have a comment with evidence before closing the goal

**Warning signs:**
- Issues marked "done" with no tool calls in their associated run transcript
- Agent run summaries that contain "task complete" language but the transcript shows only read operations
- The same issue being picked up again by a worker after being previously marked done (means the done status was wrong)

**Phase to address:** Phase 2 (morning review system) -- structured verification of overnight completions.

---

### Pitfall 6: Concurrent Agents Conflict on the Same Issue

**What goes wrong:**
The checkout mechanism in `issues.ts` uses a `checkoutRunId` column to prevent double-assignment. However, the heartbeat agent's planning loop (CEO/CoS creates and assigns issues) and the worker agent's pickup loop (worker finds and checks out issues) can race if multiple agents run concurrently within the `globalMaxConcurrentRuns` budget. With 5 concurrent slots and 7 RenAI agents, two workers can read the same "available" issue list within milliseconds and both attempt checkout. The DB constraint catches this (409 conflict), but the adapter-level handling is: report to the model that checkout failed and suggest releasing first. The model may then attempt to release an issue it doesn't own, corrupting state.

**Why it happens:**
The checkpoint is database-level optimistic locking, not a distributed queue. Concurrent agents reading the issues list get a snapshot that's stale by the time they attempt checkout. At 5 concurrent runs this is rare but not impossible overnight.

**How to avoid:**
- Set `globalMaxConcurrentRuns` to 3 (not 5) for overnight runs -- enough to have CEO, CoS, and one worker active simultaneously without creating pickup races
- Agent prompt: when checkout returns 409, do not attempt release -- skip this issue and pick the next one. The releasing instruction in the preamble is for agents that *own* the checkout.
- Add a small jitter (1-3s random delay) before each worker's checkout attempt -- not in the model but in the tool handler for `checkout`

**Warning signs:**
- Frequent 409 checkout errors in agent transcripts
- Issues that appear stuck in "in_progress" with no active run owning them
- Two runs with the same `assigneeAgentId` competing in logs within seconds of each other

**Phase to address:** Phase 1 -- concurrency tuning before overnight runs.

---

### Pitfall 7: Orphaned Runs After Crash Don't Get Retried Correctly

**What goes wrong:**
The orphan reaper (line 1813) relies on `runningProcesses` and `activeRunExecutions` being accurate, which they aren't after a restart. The code has a single-retry logic (`processLossRetryCount < 1`) but the retry enqueues a new run that starts fresh -- if the original run was mid-task (e.g., writing a file, partially updating an issue), the retry doesn't know where to resume. Worse, if the issue was checked out by the orphaned run, the new run will fail checkout with 409 and the task will be stuck.

**Why it happens:**
Crash recovery is hard. The current design optimistically assumes crashes are rare and a fresh start is acceptable. But with Qwen3 30B inference taking 30-120s per turn, a 2-hour overnight run has many windows for a macOS sleep/wake, memory pressure kill, or LM Studio crash.

**How to avoid:**
- On startup, before the scheduler ticks: for every run in "running" state, check if the associated issue has `checkoutRunId` matching the orphaned run. If yes, release the checkout before marking the run failed -- this unblocks the issue for the next agent.
- Add a pre-startup cleanup function that: (1) marks all "running" runs as "failed" with errorCode "process_lost_on_restart", (2) releases any issue checkouts held by those runs, (3) then starts the scheduler.
- Make the retry aware of the previous run's last known state (already available via `retryOfRunId`) -- inject "You are retrying after a crash. The previous run was: [summary]" into the retry's context.

**Warning signs:**
- Issues stuck in "in_progress" or "blocked" with no active run after a server restart
- Runs stuck in "running" status with a `processPid` whose OS process is no longer alive
- Morning review showing 0 completions despite many "running" entries from the night before

**Phase to address:** Phase 1 -- startup cleanup sequence.

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems in this codebase.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| In-memory locks (`startLocksByAgent`, `activeRunExecutions`) | Fast, no DB writes | Wrong after restart, causes duplicate runs, ghosts | Never -- replace with DB-backed state check on startup |
| `as any` in 108+ places across server | Skip TS friction | Type errors in runtime become silent | Never -- fix incrementally, block new additions |
| 4000-line `heartbeat.ts` monolith | Everything in one file | Impossible to trace a specific failure mode, changes break unrelated code | Currently acceptable -- extract only along natural seams (scheduling, execution, orphan reaping) |
| lmstudio_direct always forces fresh sessions | Prevents context bloat | Learnings and context can't persist across heartbeats | Acceptable for now -- the right tradeoff until session compaction is proven |
| `maxTurns = 25` flat default for all agents | Simple config | CEO and CoS have no reason to use 25 turns; workers might legitimately need more | Per-role tuning in Phase 1 |
| No per-turn token budget check | Simpler loop | Context window fills silently, quality degrades late in a run | Address in Phase 1 with cheap character count heuristic |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|-----------------|
| LM Studio chat template for Qwen3 | Using the default template which may be wrong for non-Coder Qwen3 variants | Explicitly verify which template LM Studio selects for `Qwen3-30B-A3B-Instruct-2507` -- it is not the same model as Qwen3-Coder-30B |
| LM Studio parallel slots | Setting `globalMaxConcurrentRuns=5` assuming all 5 will run concurrently | LM Studio allocates KV cache per slot -- 5 slots of Qwen3 30B may OOM a 24GB GPU. Start with 3. |
| Paperclip API `PATCH /api/issues/:id` | Sending only changed fields | The API replaces the entire object -- fetch first, merge, then PATCH. Agents that don't do this will corrupt issue state |
| Issue endpoint routing | Using `/api/companies/{id}/issues/{uuid}` | Must use `/api/issues/{uuid}` directly. The nested form does not exist. Already documented in the prompt preamble but agents still get it wrong |
| Agent learnings injection | Assuming learnings are always useful | MAX_HOT_LEARNINGS=20 with no size cap -- 20 verbose learnings can add 2,000+ tokens to every prompt. Cap individual learning body length at 200 chars. |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Full message history sent every turn | Input tokens grow linearly per turn, quadratically per session | `forceFreshSession` for lmstudio_direct (already in place) -- verify it works | After turn 10 on a complex task with large tool results |
| `tickTimers` fetches all agents every tick | DB query per tick interval (default probably 10-30s), returns all 25 agents | Fine at 25 agents -- would matter at 100+. Not a current concern. | Never at current scale |
| Simultaneous heartbeats all hitting LM Studio | 5 agents each sending a 6,000-token prompt simultaneously causes LM Studio to queue or OOM | `globalMaxConcurrentRuns=3`, staggered heartbeat intervals (CEO every 60m, CoS every 30m, workers every 15m) | When 5+ agents are all scheduled at the same clock tick |
| Morning review manual scan of all run transcripts | Time-consuming, easy to miss important events | Structured run summary extraction (already in `heartbeat-run-summary.ts`) -- verify summaries are human-readable and complete | Every morning of overnight operation |

---

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces for overnight autonomous operation.

- [ ] **Startup cleanup:** The server starts and heartbeat ticks without clearing orphaned runs first -- verify startup calls `reapOrphanedRuns` before any `tickTimers`
- [ ] **Context budget:** `maxTurns=25` is set but no per-run token budget check exists -- verify `totalInputTokens` is logged and alertable
- [ ] **CEO exit contract:** CEO heartbeat ends cleanly without hitting `maxTurns` -- verify by running the CEO once and checking whether it exits on its own or is cut off
- [ ] **Issue release on restart:** Issues with `checkoutRunId` pointing to a dead run are released -- verify after killing and restarting the server mid-run
- [ ] **Tool call format:** Qwen3 30B tool calls use native JSON, not XML format -- verify by checking `[paperclip:lmstudio] Parsed N tool call(s) from text` appears rarely or never in logs
- [ ] **Concurrency budget:** `globalMaxConcurrentRuns` is set correctly for the GPU -- verify LM Studio doesn't OOM with 3 simultaneous 30B inferences
- [ ] **Working hours gate:** `workingHoursEnabled` is set and the platform will actually stop scheduling at 06:00 -- verify with a manual `tickTimers` call outside the window
- [ ] **Fresh session enforcement:** `lmstudio_direct` always gets `forceFreshSession=true` -- verify by checking no run for lmstudio_direct carries a session resume from a prior run

---

## Recovery Strategies

When pitfalls occur despite prevention.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| In-memory lock survivor after restart | LOW | Run `UPDATE heartbeat_runs SET status='failed', error='process_lost_on_restart' WHERE status='running'` then restart server |
| CEO stuck in loop, run hits maxTurns | LOW | Reduce `maxTurns` to 15 for CEO, add explicit "CONCLUDE AND STOP" instruction to HEARTBEAT.md |
| Context window exhaustion mid-run | LOW | Run already ends (hits maxTurns or timeout). Add token monitoring. Nothing to recover -- it's self-limiting. |
| Issue stuck in checkout by orphaned run | MEDIUM | Find the orphaned run ID, then `POST /api/issues/:id/release` manually. Then restart and verify startup cleanup handles this automatically next time. |
| Two agents fought over same issue, state corrupt | MEDIUM | Check the issue's `checkoutRunId`, `assigneeAgentId`, and status. Manually set to consistent state. Add per-agent checkout jitter. |
| Agent hallucinated task complete, underlying work missing | HIGH | Re-open the issue, add a comment noting it was incorrectly marked done. Audit similar issues from the same run. Adjust prompts to require verification evidence. |
| LM Studio OOM from too many concurrent slots | LOW | Restart LM Studio, reduce `globalMaxConcurrentRuns` to 2, restart Paperclip server |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| In-memory locks don't survive restarts | Phase 1: Stability Foundation | Kill server mid-run, restart, verify no duplicate runs appear |
| CEO/coordinator agent loops | Phase 1: Stability Foundation | Run CEO manually, verify it exits before `maxTurns` |
| Context window fills silently | Phase 1: Stability Foundation | Instrument `totalInputTokens` per turn, verify no run exceeds 20K |
| Qwen3 tool call format unreliability | Phase 1: Stability Foundation | Check LM Studio chat template, run a single agent turn and inspect raw tool call logs |
| Silent task fabrication | Phase 2: Morning Review System | Build transcript analyzer that flags "done" without evidence; audit after first overnight |
| Concurrent issue checkout conflicts | Phase 1: Stability Foundation | Set `globalMaxConcurrentRuns=3`, add checkout jitter |
| Orphaned runs blocking issue checkouts | Phase 1: Stability Foundation | Verify startup cleanup function releases orphaned checkouts before first tick |

---

## Sources

- Codebase analysis: `/Users/jasoneveraert/Projects/paperclip/server/src/services/heartbeat.ts` (lines 68, 822, 1719-1784, 1813-1912, 3893-3941)
- Codebase analysis: `/Users/jasoneveraert/Projects/paperclip/packages/adapters/lmstudio-direct/src/server/execute.ts` (agentic loop, session handling, `consecutiveMalformed` counter)
- Codebase analysis: `/Users/jasoneveraert/Projects/paperclip/packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` (system prompt assembly, context sections)
- [Qwen3 Coder 30B tool call format issue -- LM Studio bug tracker](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/825): confirmed XML format mismatch with OpenAI tool-call standard
- [Unreliable native function calling Qwen3 Coder 30B -- QwenLM GitHub](https://github.com/QwenLM/Qwen3-Coder/issues/475): confirmed missing `<tool_call>` tag is a training-level issue, not template-only
- [LLM tool-calling infinite loop failure mode -- Medium, Jan 2026](https://medium.com/@komalbaparmar007/llm-tool-calling-in-production-rate-limits-retries-and-the-infinite-loop-failure-mode-you-must-2a1e2a1e84c8): identical repeated tool calls with unchanged arguments are a loop regardless of individual-step reasonableness
- [Why multi-agent LLM systems fail -- Galileo](https://galileo.ai/blog/multi-agent-llm-systems-fail): state management, no cross-check between executor and reporter
- [Agent deployment gap -- ZenML](https://www.zenml.io/blog/the-agent-deployment-gap-why-your-llm-loop-isnt-production-ready-and-what-to-do-about-it): state persistence across restarts is the most common production gap
- [AI agents horror stories -- $47,000 loop -- Tech Startups](https://techstartups.com/2025/11/14/ai-agents-horror-stories-how-a-47000-failure-exposed-the-hype-and-hidden-risks-of-multi-agent-systems/): two agents communicating for 11 days before detection
- [Context window problem for agents -- Factory.ai](https://factory.ai/news/context-window-problem): performance degrades before the window limit, not at it
- [Effective context engineering -- Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents): treat context as a finite resource, load only what the current task requires

---
*Pitfalls research for: AI agent orchestration with local LLM (overnight autonomous operation)*
*Researched: 2026-03-21*
