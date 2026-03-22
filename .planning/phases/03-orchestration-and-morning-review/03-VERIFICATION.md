---
phase: 03-orchestration-and-morning-review
verified: 2026-03-22T13:00:00Z
status: gaps_found
score: 9/11 must-haves verified
re_verification: false
gaps:
  - truth: "CoS heartbeat finds idle workers and creates issues on Qwen3 32B dense model"
    status: partial
    reason: "CoS completed Steps 1-3 (identity, worker/issue fetch, idle worker detection) but failed at Step 4 because it used GET instead of POST for issue checkout, triggering the no_progress loop detector. The SUMMARY documents the root cause as a missing explicit HTTP method in HEARTBEAT.md, but the fix has not been applied -- the checkout instruction is absent from the current chief-of-staff/HEARTBEAT.md entirely."
    artifacts:
      - path: "~/Projects/renai/agents/chief-of-staff/HEARTBEAT.md"
        issue: "Step 4 shows POST for issue creation but has no checkout step. The original failure was on issue checkout (GET instead of POST). The current HEARTBEAT.md has no checkout instruction at all -- it is unclear whether checkout was removed intentionally or the fix was skipped."
    missing:
      - "Confirm whether issue checkout is still required in the CoS workflow. If yes, add explicit checkout instruction with HTTP method. If no, document why it was removed."
      - "Re-run CoS heartbeat on Qwen3 32B dense to confirm Step 4 completes (issue creation + assignment) without triggering no_progress"
  - truth: "CEOX-03: CEO produces reviewable goal progress summary on each heartbeat"
    status: partial
    reason: "CEO validation showed the agent wrote the progress summary as assistant text rather than POSTing it as a comment to the Launch MVP issue via API. The HEARTBEAT.md Step 5 instruction says POST to an issue comment but lacks the launchMvpIssueId value, making the API call ambiguous. SUMMARY flags this as a 'prompt refinement needed' deviation but no fix was applied."
    artifacts:
      - path: "~/Projects/renai/agents/ceo/HEARTBEAT.md"
        issue: "Step 5 says 'POST /api/issues/{launchMvpIssueId}/comments' but {launchMvpIssueId} is a placeholder that the agent cannot resolve without an additional API call. The CEO agent skipped the API call and wrote the summary as free text instead."
    missing:
      - "Either replace {launchMvpIssueId} with the actual UUID of the Launch MVP issue, or change Step 5 to use a queryable approach (e.g., GET /api/companies/{companyId}/issues?q=launch+mvp then POST comment)"
      - "Re-run CEO heartbeat to confirm progress summary is persisted as an issue comment (not just assistant text)"
human_verification:
  - test: "Navigate to /{companyPrefix}/morning-review in browser"
    expected: "Page renders with stats bar (runs, agents with errors, issues completed, issues created), per-agent cards showing run count + last status + turn count, expandable error rows on failed agents, Sunrise icon in header, Refresh button"
    why_human: "UI rendering, layout correctness, and visual hierarchy cannot be verified programmatically"
  - test: "Click Refresh button on morning review page"
    expected: "RefreshCw icon animates (spin) while fetching, data reloads, no page navigation"
    why_human: "Interactive state behavior requires browser"
  - test: "Click error count on an agent card that has failed runs"
    expected: "Inline error details expand below the agent row showing error code, error text, turn count"
    why_human: "Expandable row toggle requires browser interaction"
  - test: "Run CoS heartbeat on Qwen3 32B dense after any HEARTBEAT.md fix"
    expected: "CoS completes all 6 steps, creates 1-3 issues assigned to correct worker agents, heartbeat_summary emitted with exit_reason: clean"
    why_human: "Requires LM Studio running with Qwen3 32B, RenAI agents active"
---

# Phase 3: Orchestration and Morning Review Verification Report

**Phase Goal:** CEO and Chief of Staff heartbeats complete reliably within context limits and produce work; Jason gets a 2-minute morning review of all overnight activity
**Verified:** 2026-03-22T13:00:00Z
**Status:** gaps_found
**Re-verification:** No -- initial verification

## Goal Achievement

### Success Criteria from ROADMAP.md

| # | Success Criterion | Status | Evidence |
|---|---|---|---|
| 1 | CEO heartbeat completes within 15 turns with structured exit signal | VERIFIED | CEO ran 5 turns, heartbeat_summary emitted with exit_reason: "clean". Commit 12a3ee28. |
| 2 | Chief of Staff creates at least one actionable issue per heartbeat when goal gaps exist, assigns to correct worker | PARTIAL | CoS completed idle worker detection (Steps 1-3) but Step 4 failed (GET/POST error). Issue creation/assignment not confirmed. |
| 3 | Morning review page shows all overnight runs for all 7 RenAI agents with error highlights and turn counts without opening individual transcripts | VERIFIED | Full implementation confirmed -- service, route, UI page, sidebar link all wired. |
| 4 | Idle agents with no work log a lightweight status rather than a full run record | VERIFIED | IDLE-01..03 were completed in Phase 1 and remain in place (pre-check exits before LM Studio call). |

### Observable Truths (from Plan must_haves)

#### Plan 03-01: heartbeat_summary event + CEO/CoS validation

| # | Truth | Status | Evidence |
|---|---|---|---|
| 1 | Adapter emits heartbeat_summary on clean exit with exit_reason, steps_completed, final_text | VERIFIED | Lines 805-815 of execute.ts. Gated on `!timedOut`. Fields: exit_reason, steps_completed, total_turns, final_text (capped 500 chars). |
| 2 | Adapter does NOT emit heartbeat_summary on timeout, loop-kill, context-abort, or crash | VERIFIED | Event gated on `!timedOut`; all error paths return early before reaching line 805. |
| 3 | maxTurns exit distinguishable from clean break via exit_reason field | VERIFIED | `exitedCleanly` boolean set at line 580 (no-tool-call break). Line 810: `exit_reason: exitedCleanly ? "clean" : "max_turns"`. |
| 4 | CEO heartbeat completes all 6 steps on Qwen3 32B dense | VERIFIED | Human validation confirmed 5-turn completion, all 6 steps followed. Documented in SUMMARY. |
| 5 | CoS heartbeat finds idle workers and creates issues on Qwen3 32B dense | FAILED | Steps 1-3 completed; Step 4 failed (GET/POST). No confirmed issue creation. |

#### Plan 03-02: Morning review API and UI

| # | Truth | Status | Evidence |
|---|---|---|---|
| 1 | Jason can see all overnight runs for all agents in a single per-company page | VERIFIED | MorningReview.tsx renders all agents from API response, including those with 0 runs. |
| 2 | Each agent row shows run count, last status, issues completed, issues created, total turns, and errors | VERIFIED | AgentCard component at lines 23-151 renders all required fields. |
| 3 | Error runs are expandable inline showing error code, last assistant message, and turn count | VERIFIED | Expandable section at lines 122-148, shows errorCode, error text, turns. |
| 4 | Page works without reading individual run transcripts | VERIFIED | All data aggregated server-side in morning-review.ts service. No transcript links required. |
| 5 | Page is accessible from sidebar navigation | VERIFIED | Sidebar.tsx line 123: SidebarNavItem to="/morning-review" with Sunrise icon. |
| 6 | Page has manual refresh button | VERIFIED | RefreshCw button at lines 182-190, calls refetch(), isFetching drives spinner. |

**Score:** 9/11 truths verified (2 partial/failed)

### Required Artifacts

| Artifact | Status | Details |
|---|---|---|
| `packages/adapters/lmstudio-direct/src/server/execute.ts` | VERIFIED | Lines 388, 580, 805-815: exitedCleanly flag, clean exit assignment, heartbeat_summary emission. Commit 12a3ee28. |
| `server/src/services/morning-review.ts` | VERIFIED | 177 lines. Exports morningReviewService(db). 6 aggregation queries. No N+1. |
| `server/src/routes/morning-review.ts` | VERIFIED | 19 lines. Exports morningReviewRoutes. GET /companies/:companyId/morning-review with hours param capped at 168. |
| `ui/src/pages/MorningReview.tsx` | VERIFIED | 259 lines. Exports MorningReview. Full implementation with AgentCard, stats bar, expand/collapse, refresh button. |
| `ui/src/api/morningReview.ts` | VERIFIED | 50 lines. Exports morningReviewApi with MorningReviewSummary and MorningReviewAgentSummary types. |
| `~/Projects/renai/agents/ceo/HEARTBEAT.md` | PARTIAL | Step 5 uses {launchMvpIssueId} placeholder -- agent cannot resolve this without extra API call. CEO skipped API call in validation. |
| `~/Projects/renai/agents/chief-of-staff/HEARTBEAT.md` | PARTIAL | Step 4 shows issue creation POST but no checkout instruction. Validation failed at checkout (GET/POST error). Current file has no checkout step at all. |

### Key Link Verification

| From | To | Via | Status | Details |
|---|---|---|---|---|
| execute.ts | heartbeat_run_events | emitEvent("heartbeat_summary") | VERIFIED | Lines 805-815, pattern confirmed. Only fires on non-timeout success path. |
| MorningReview.tsx | /api/companies/:companyId/morning-review | TanStack Query + morningReviewApi.summary | VERIFIED | Lines 162-167: useQuery with morningReviewApi.summary(selectedCompanyId, hours). |
| morning-review.ts (route) | morning-review.ts (service) | morningReviewService(db).summary(companyId) | VERIFIED | Route line 8: `const svc = morningReviewService(db)`, line 14: `svc.summary(companyId, hours)`. |
| morning-review.ts (service) | heartbeat_runs + agents + issues + agentHealthState tables | Drizzle aggregation with groupBy agentId | VERIFIED | Lines 11-100: 6 queries, groupBy on agentId confirmed at lines 30, 85, 100. |
| server/src/app.ts | morning-review route | morningReviewRoutes(db) after dashboardRoutes | VERIFIED | app.ts line 158: `api.use(morningReviewRoutes(db))`. |
| ui/src/App.tsx | MorningReview.tsx | Route path="morning-review" in boardRoutes() | VERIFIED | Line 176 (before line 177: `:pluginRoutePath` catch-all). Ordering correct. |
| ui/src/components/Sidebar.tsx | /morning-review route | SidebarNavItem | VERIFIED | Line 123: `<SidebarNavItem to="/morning-review" label="Morning Review" icon={Sunrise} />`. |

### Requirements Coverage

| Requirement | Plan | Description | Status | Evidence |
|---|---|---|---|---|
| CEOX-01 | 03-01 | CEO heartbeat completes planning cycle within 32K context | VERIFIED | CEO ran 5 turns, 35,998 input tokens (well under 128K context). heartbeat_summary exit_reason: "clean". |
| CEOX-02 | 03-01 | CEO heartbeat has deterministic exit contract | VERIFIED | heartbeat_summary event at line 805-815 with exit_reason "clean" or "max_turns". Emitted on every success path. |
| CEOX-03 | 03-01 | CEO produces reviewable goal progress summary on each heartbeat | PARTIAL | Step 5 in HEARTBEAT.md instructs a POST to an issue comment, but {launchMvpIssueId} is unresolvable. CEO wrote summary as assistant text instead. Progress summary produced, but not persisted to API. |
| COSD-01 | 03-01 | CoS identifies goal gaps from current issue/goal state | VERIFIED | CoS Steps 2-3 in HEARTBEAT.md: fetches agents + issues, identifies idle workers. Validated Steps 1-3 completed successfully. |
| COSD-02 | 03-01 | CoS creates specific actionable issues from identified gaps | FAILED | Step 4 failed during validation. Issue creation (POST) was not reached due to checkout GET/POST bug. |
| COSD-03 | 03-01 | CoS assigns issues to appropriate worker agents based on role | FAILED | Not validated -- Step 4 did not complete. |
| COSD-04 | 03-01 | CoS detects idle workers and ensures they have assigned work | PARTIAL | Idle worker detection (Step 3) validated and working. Assignment (Step 4) not validated. |
| MREV-01 | 03-02 | Morning digest summarizes all overnight agent activity | VERIFIED | Service returns runs, issues completed/created, errors per agent over configurable hours window. |
| MREV-02 | 03-02 | Digest highlights runs needing human review | VERIFIED | Agents with failures sort to top. Red border on error cards. agentsWithErrors/agentsInBackoff in stats bar. |
| MREV-03 | 03-02 | Digest accessible without reading individual run transcripts | VERIFIED | All data aggregated server-side. Error detail (errorCode + error text + turns) surfaced inline. |
| MREV-04 | 03-02 | Digest covers all 7 RenAI agents in a single view | VERIFIED | agentRows query pulls ALL agents for the company; agents with 0 runs still appear. |

**Requirements satisfied:** 7/11
**Requirements partial:** 2/11 (CEOX-03, COSD-04)
**Requirements failed:** 2/11 (COSD-02, COSD-03)

### Anti-Patterns Found

No anti-patterns found in modified files. All four morning review files (service, route, API client, page) are fully implemented with no stubs, placeholder comments, TODO markers, or hardcoded empty data flows.

### Human Verification Required

#### 1. Morning Review Page Rendering

**Test:** Navigate to `/{companyPrefix}/morning-review` in the browser
**Expected:** Page renders with a 4-column stats bar (Runs, Agents w/ errors, Issues completed, Issues created), per-agent cards with run count/status/turn count, Sunrise icon in the header, Refresh button visible
**Why human:** UI rendering and visual correctness cannot be verified programmatically

#### 2. Manual Refresh Interaction

**Test:** Click the Refresh button on the morning review page
**Expected:** RefreshCw icon spins while fetching, data updates, no page navigation occurs
**Why human:** Interactive spinner state and refetch behavior require browser

#### 3. Expandable Error Row

**Test:** If any agent has failed runs, click the error count on its card
**Expected:** Inline error detail section expands showing error code (e.g., "stuck_loop"), error message text, and turn count
**Why human:** Toggle state behavior requires browser interaction

#### 4. CoS Re-validation After Prompt Fix

**Test:** Apply HEARTBEAT.md fix (see Gaps), then trigger a CoS heartbeat on Qwen3 32B dense with at least one idle worker
**Expected:** CoS completes all 6 steps, creates 1-3 issues assigned to correct worker agents, `heartbeat_summary` event emitted with `exit_reason: "clean"`
**Why human:** Requires LM Studio running with Qwen3 32B loaded, RenAI company active, idle workers present

### Gaps Summary

Two related gaps block full goal achievement. Both are in the agent instruction files outside the Paperclip repo (`~/Projects/renai/agents/`) -- the platform changes are all verified.

**Gap 1: CoS Step 4 not validated (COSD-02, COSD-03)**

The CoS validation run failed at Step 4 because the agent used GET instead of POST for issue checkout. The SUMMARY identified the root cause as missing explicit HTTP method guidance in HEARTBEAT.md. However, the current `chief-of-staff/HEARTBEAT.md` has no checkout step at all -- either it was intentionally removed (checkout may no longer be part of the workflow) or the fix was skipped. Either way, a re-run on the actual model has not been performed. Until CoS completes Step 4 (creates and assigns an issue), COSD-02 and COSD-03 remain unconfirmed.

**Gap 2: CEO progress summary not persisted to API (CEOX-03)**

The CEO writes a high-quality progress summary (validated in the run), but writes it as assistant text rather than posting it to an issue comment via API. The root cause is that HEARTBEAT.md Step 5 uses `{launchMvpIssueId}` as a placeholder -- the agent cannot resolve this without an additional GET call that the instructions don't guide it to make. The requirement CEOX-03 asks for a "reviewable" summary; a summary that exists only in the run transcript (not in the issue comment thread) is less discoverable and doesn't fully satisfy the requirement.

**Root cause grouping:** Both gaps are one-line fixes to agent instruction files, not platform changes. They are low-effort and can be resolved before re-verification.

---

_Verified: 2026-03-22T13:00:00Z_
_Verifier: Claude (gsd-verifier)_
