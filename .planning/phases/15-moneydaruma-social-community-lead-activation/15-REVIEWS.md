---
phase: 15
reviewers: [codex]
reviewed_at: "2026-03-28T09:08:00Z"
plans_reviewed: [15-01-PLAN.md, 15-02-PLAN.md]
---

# Cross-AI Plan Review -- Phase 15

## Codex Review (GPT-5.4, reasoning: xhigh)

### Key Findings

- **[HIGH]** 15-01 enables the agent before the audit issue and n8n webhook are guaranteed ready. Race to no_work or webhook 404.
- **[HIGH]** 15-02 validates a manual wake path, not the timer wake path that actually matters for 05:00 JST.
- **[HIGH]** Neither plan covers the stated success criterion of 3 consecutive days without failure.
- **[HIGH]** A manual heartbeat can re-anchor the 86400-second cadence away from 05:00 JST.
- **[MEDIUM]** Both plans are light on idempotency and rollback.

### 15-01 Assessment

**Summary:** Strong setup plan grounded in live research. Correctly reuses existing agent and avoids scope creep. Main weakness: operational ordering resumes agent before prerequisites are ready.

**Strengths:**
- Uses existing agent instead of creating duplicate runtime state
- Correctly calls out adapterConfig merge requirement and no_work idle-check trap
- Avoids scope creep by reusing LM Studio, n8n, Publer, existing topic queue
- Captures important config values and external dependencies explicitly

**Concerns:**
- **[HIGH]** Task order unsafe: Task 2 resumes agent before Task 3 creates active issue and activates webhook
- **[HIGH]** Enables live daily agent before end-to-end validation and human approval
- **[MEDIUM]** Issue creation not idempotent -- re-running creates duplicates
- **[MEDIUM]** File verification too weak for "copy exactly" requirements
- **[MEDIUM]** Secret retrieval / n8n activation under-specified

**Suggestions:**
- Keep agent paused through all setup. Create/reuse audit issue, activate n8n, then only resume after validation
- Make audit issue creation idempotent: search existing by title before POST
- Add explicit failure path: if any prerequisite fails, leave agent paused
- Replace grep-only file verification with stronger content check

**Risk:** MEDIUM

### 15-02 Assessment

**Summary:** Useful smoke-test but validates wrong behavior: manual wake doesn't prove scheduled 05:00 JST timer path and can disturb the schedule.

**Strengths:**
- Good prerequisite checks (Paperclip, LM Studio, webhook, active issue)
- Correctly anticipates main failure modes
- Human quality gate for content voice and draft verification

**Concerns:**
- **[HIGH]** Manual POST /heartbeat is not equivalent to timer wake -- doesn't prove working-hours gating or timer eligibility
- **[HIGH]** Manual run shifts next interval-based run away from 05:00 JST
- **[HIGH]** No coverage for 3 consecutive days requirement
- **[HIGH]** No rollback if Jason rejects output
- **[MEDIUM]** Automated verification only checks "latest run succeeded" -- not 5 posts, draft mode, topic consumption, audit comments, or content mix

**Suggestions:**
- Add timer-path validation step (confirm run triggered by scheduler)
- Add 3-day soak plan with recorded run IDs, start times, durations, outcomes
- Add rollback branch: if human review fails, pause agent and deactivate workflow
- Strengthen verification with machine-readable checks on audit comments, topic-queue.json, n8n logs

**Risk:** HIGH

## Consensus Summary

### Agreed Concerns (single reviewer, but HIGH confidence)
1. **Activation ordering** -- agent must stay paused until all prerequisites (audit issue, n8n activation) are confirmed
2. **Timer vs manual wake** -- manual testing doesn't validate the actual production path
3. **3-day soak gap** -- success criterion explicitly requires 3 consecutive days, plans only cover 1 test
4. **Schedule drift** -- manual heartbeat can shift the 86400s interval away from 05:00 JST

### Recommended Fixes
1. Reorder 15-01: create issue + activate n8n BEFORE resuming agent
2. Add idempotent issue creation (search before POST)
3. Add a brief soak monitoring period (even 2 days covers criterion 6)
4. Add rollback path in 15-02 (pause agent if test fails)

