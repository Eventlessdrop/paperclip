# Local Patches Ledger

This file tracks every `// LOCAL/JASON:` (or `-- LOCAL/JASON:` for SQL) patch applied to upstream Paperclip source. **After every `git pull upstream master`**, grep for the markers and confirm each patch survived. If any were reverted by the merge, reapply them.

```bash
grep -rn "LOCAL/JASON" server/ packages/ ui/ cli/
```

---

## Active patches

### 1. UTF-8-safe truncation in heartbeat run selects

**File:** `server/src/services/heartbeat.ts` (2 sites)

**Problem:** Paperclip's embedded Postgres at `~/.paperclip/instances/default/db` is created with `SQL_ASCII` encoding, not `UTF8`. In SQL_ASCII databases, Postgres treats text columns as raw bytes - so `left(text, N)` truncates by bytes, not characters. When the truncation offset lands inside a multi-byte UTF-8 sequence (common triggers: Hermes CLI box-drawing borders like `0xe2 0x94 0x80`, Japanese content like `0xe6 0xb3 0xa2 = wave`), Postgres strands an orphan lead byte. When the resulting text is shipped to a `client_encoding=UTF8` client (which `postgres.js` uses by default), Postgres raises error `22021` "invalid byte sequence for encoding UTF8" and the API returns 500.

**Symptom (before fix):** 500 errors on `GET /api/companies/:id/heartbeat-runs` (per-agent Runs tab, inbox badge).

**Fix pattern:**

- For `heartbeatRunListResultColumns` (list endpoint, small payloads): **remove the SQL-level `left()` entirely**; rely on TypeScript-side `summarizeHeartbeatRunResultJson()` to truncate safely by code point.
- For `heartbeatRunSafeResultJsonColumn` (size-guarded fallback for oversized rows): **wrap `left(...)` with `regexp_replace` stripping any trailing partial lead-byte sequence**: `E'[\\xC0-\\xF7][\\x80-\\xBF]{0,2}$'`. May occasionally remove a complete 1-3 byte char that sits exactly at the boundary -- acceptable for the rarely-hit oversized path.

**Companion change retired 2026-04-23:** The original sibling patch in `issues.ts` (description field truncation) was retired during the upstream merge because **upstream adopted a stricter fix** in `services/issues.ts`: base64-encode the `substring()` output at SQL level (bypassing UTF-8 validation entirely) and decode in TS via `decodeDatabaseTextPreview()` + `truncateByCodePoint()`. The LOCAL/JASON regex patch is no longer needed there.

**When to remove this patch:**

- If upstream migrates the embedded Postgres instance to `UTF8` encoding, `left()` becomes character-based and these patches become no-ops (but still safe to keep).
- If upstream adopts the same base64 approach in `heartbeat.ts` that they already use in `issues.ts`, this patch retires too.

**Upstream PR:** TODO - file at `paperclipai/paperclip`.

**Reproduction (before fix):**

```bash
# Returns 500 for any company with Hermes agent runs that produced
# box-drawing borders or Japanese content with truncation-boundary alignment
curl -s "http://127.0.0.1:3100/api/companies/<companyId>/heartbeat-runs?limit=200"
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

---

### 3. Additional local extensions surfaced during 2026-04-23 upstream merge

The merge also explicitly annotated these pre-existing local extensions with `LOCAL/JASON:` markers so they survive future merges. They are not new fixes, just now labelled:

- `server/src/services/heartbeat.ts` - `reapOrphanedRuns({ includeRunning, excludeQueued })` option flags (upstream signature takes `{ staleThresholdMs }` only).
- `server/src/services/heartbeat.ts` - run-log read path: multi-handle fallback loop + read-time `redactCurrentUserText` (upstream simplified to single-handle, assumes write-time redaction).
- `server/src/index.ts` - startup reap sequence: OS-level `reapOrphanedProcesses()` (pid-tracker), `server_restart` errorCode tagging (D-12), `checkoutRunId` clearing on reaped issues (D-13).
- `server/src/adapters/registry.ts` - `lmstudio_direct` adapter (local-only), Hermes runtime-config merging (`applyResolvedHermesRuntimeConfig`), Hermes CLI auto-discovery (`resolveHermesCommandFromKnownLocations`, `injectResolvedHermesCommand`, `prepareHermesExecutionContext`), `readHermesModelConfig` / `listHermesModels`.
- `ui/src/pages/OrgChart.tsx` - current-issue chip, heartbeat-age suffix next to adapter, budget utilization bar on org chart cards.
- `ui/src/App.tsx`, `ui/src/components/InstanceSidebar.tsx`, `ui/src/lib/queryKeys.ts` - morning-review / platform-settings / UX-lab routes and query keys (local-only pages).

Run `grep -rn "LOCAL/JASON" server/ packages/ ui/ cli/` to enumerate.

---

## Merge discipline

1. Before `git merge upstream/master`, commit your tree so you can diff.
2. After merge, run `grep -rn "LOCAL/JASON" server/ packages/ ui/ cli/` and compare with this file's "Active patches" count.
3. If any patches are missing, check `git log -p --follow <file>` for the period since last merge - upstream may have rewritten the affected region. Reapply carefully, preserving the marker comment.
4. If upstream already fixed the underlying issue, remove the patch and strike its entry from this file.
