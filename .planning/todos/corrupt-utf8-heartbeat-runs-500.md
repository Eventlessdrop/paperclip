---
title: "Corrupt UTF-8 in heartbeat_runs table causes 500 on runs list endpoint"
area: server
priority: high
status: open
created: 2026-03-24
source: phase-7-e2e-testing
---

## Problem

`GET /api/companies/:id/heartbeat-runs` returns 500 with:
```
PostgresError: invalid byte sequence for encoding "UTF8": 0xe5 0xbb 0x22
```

The `summarizeHeartbeatRunResultJson` function in `server/src/services/heartbeat.ts` truncates JSON fields using SQL `left()`, which can split multi-byte UTF-8 characters mid-sequence. When Qwen3 outputs Japanese text that gets stored in `resultJson`, `stderrExcerpt`, or `stdoutExcerpt`, the `left(text, 500)` call can cut in the middle of a 3-byte character, producing invalid UTF-8.

## Impact

- The heartbeat-runs list endpoint is completely broken for any company with a run containing Japanese text
- The agent detail "Runs" tab shows "No runs yet." because the API returns 500
- Dashboard and morning review background queries may also fail

## Fix Required

1. **Immediate**: Find and clean the corrupt row(s) in the database
2. **Prevention**: Fix `summarizeHeartbeatRunResultJson` to use a UTF-8-safe truncation method instead of raw SQL `left()`. Options:
   - Use `substring(text from 1 for 500)` which is encoding-aware in PostgreSQL
   - Or truncate in TypeScript after the query instead of in SQL
3. **Defense**: Add UTF-8 sanitization to the run log storage path (before writing to DB)

## Key Files

- `server/src/services/heartbeat.ts` -- `summarizeHeartbeatRunResultJson` function (around line 155-170)
- `packages/db/src/schema/heartbeat_runs.ts` -- schema definition for text fields
