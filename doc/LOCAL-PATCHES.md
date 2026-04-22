# Local Patches Ledger

This file tracks every `// LOCAL/JASON:` (or `-- LOCAL/JASON:` for SQL) patch applied to upstream Paperclip source. **After every `git pull upstream master`**, grep for the markers and confirm each patch survived. If any were reverted by the merge, reapply them.

```bash
grep -rn "LOCAL/JASON" server/ packages/ ui/ cli/
```

---

## Active patches

### 1. UTF-8-safe truncation in heartbeat run selects

**Files:**
- `server/src/services/heartbeat.ts` (3 edit sites)
- `server/src/services/issues.ts` (1 edit site)

**Problem:** Paperclip's embedded Postgres at `~/.paperclip/instances/default/db` is created with `SQL_ASCII` encoding, not `UTF8`. In SQL_ASCII databases, Postgres treats text columns as raw bytes - so `left(text, N)` and `substring(text FROM 1 FOR N)` truncate by bytes, not characters. When the truncation offset lands inside a multi-byte UTF-8 sequence (common triggers: Hermes CLI box-drawing borders like `0xe2 0x94 0x80`, Japanese content like `0xe6 0xb3 0xa2 = 波`), Postgres strands an orphan lead byte. When the resulting text is shipped to a `client_encoding=UTF8` client (which `postgres.js` uses by default), Postgres raises error `22021` "invalid byte sequence for encoding UTF8" and the API returns 500.

**Symptom:** 500 errors on:
- `GET /api/companies/:id/heartbeat-runs` (per-agent Runs tab, inbox badge)
- `GET /api/companies/:id/issues?status=...&touchedByUserId=me` (inbox filtering)

**Fix pattern:**

- For list columns where the payload is small and the TypeScript path already truncates via `summarizeHeartbeatRunResultJson()`, **remove the SQL-level `left()` entirely** (see `heartbeatRunListResultColumns` in `heartbeat.ts:449-458`).
- For size-guarded rebuild paths (`heartbeatRunSafeResultJsonColumn`) and for inline truncation (`issues.ts` description field), **wrap `left(...)` / `substring(...)` with `regexp_replace` that strips any trailing partial lead-byte sequence**: `E'[\\xC0-\\xF7][\\x80-\\xBF]{0,2}$'`. This may occasionally remove a complete 1-3 byte char that sits exactly at the boundary - acceptable tradeoff vs a 500.

**When to remove this patch:**

- If upstream migrates the embedded Postgres instance to `UTF8` encoding, `left()` and `substring()` become character-based and these patches become no-ops (but still safe to keep).
- If upstream accepts the same fix, the marker comments still help but the code diff collapses to zero.

**Upstream PR:** TODO - file at `paperclipai/paperclip`.

**Reproduction:**

```bash
# Before fix: returns 500 for any company with Hermes agent runs that produced
# box-drawing borders or Japanese content with truncation-boundary alignment
curl -s "http://127.0.0.1:3101/api/companies/<companyId>/heartbeat-runs?limit=200"
```

---

### 2. Null-safe destructure in dashboard summary

**File:** `server/src/services/dashboard.ts:64-79`

**Problem:** Upstream destructures `const [{ monthSpend }] = await db.select(...).from(costEvents).where(...)`. The SQL aggregates with `sum()` and `coalesce(..., 0)`, which should return exactly one row - but observed in practice that the returned array is empty for companies with no `cost_events` rows in the period (example: the Everaert Family company). The destructure then throws `TypeError: Cannot read properties of undefined (reading 'monthSpend')`.

**Symptom:** 500 error on `GET /api/companies/:id/sidebar-badges` for certain companies.

**Fix pattern:** Read into an intermediate variable and null-coalesce: `const monthSpend = monthSpendRows[0]?.monthSpend ?? 0;`.

**When to remove this patch:**

- If upstream fixes the destructure or the underlying query, remove once confirmed.

---

## Merge discipline

1. Before `git merge upstream/master`, commit your tree so you can diff.
2. After merge, run `grep -rn "LOCAL/JASON" server/ packages/ ui/ cli/` and compare with this file's "Active patches" count.
3. If any patches are missing, check `git log -p --follow <file>` for the period since last merge - upstream may have rewritten the affected region. Reapply carefully, preserving the marker comment.
4. If upstream already fixed the underlying issue, remove the patch and strike its entry from this file.
