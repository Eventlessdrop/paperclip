# Tiered Learning Memory Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add tiered memory (HOT/WARM/COLD) with time-based decay and promotion gates to the agent learnings system, preventing prompt bloat while preserving institutional knowledge.

**Architecture:** Add `tier` and `lastAppliedAt` columns to `agent_learnings`. Modify `getForContext()` to only inject HOT-tier learnings. Add a decay function that runs periodically to demote stale learnings. Promotion requires 3+ recurrences.

**Tech Stack:** TypeScript, Drizzle ORM, PostgreSQL, Vitest

---

## Reference: Current State

- Schema: `packages/db/src/schema/agent_learnings.ts`
- Service: `server/src/services/agent-learnings.ts`
- Prompt injection: `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts:317-335`
- Constants: `packages/shared/src/constants.ts:661-668`
- Existing statuses: `pending`, `confirmed`, `promoted`, `archived`
- Current injection: `getForContext()` returns up to 50 learnings with status `confirmed` or `promoted`, sorted by priority + recurrence

## Design Decisions

- **Tier replaces status for injection logic.** Status tracks lifecycle (pending -> confirmed -> archived). Tier tracks prompt injection (HOT = always injected, WARM = contextual, COLD = archived). They're orthogonal.
- **HOT tier max: 20 learnings per agent.** Keeps prompt overhead under ~500 tokens. WARM tier not injected (future: load when goal/area matches task).
- **Promotion: 3+ recurrences auto-promotes to HOT.** No manual confirmation needed for v1 (agents can't approve things). Board can manually promote via API.
- **Decay: 30 days unused -> demote one tier.** HOT -> WARM -> COLD. Runs as periodic background job.

---

## Chunk 1: Schema + Service Changes

### Task 1: Add tier and lastAppliedAt columns to schema

**Files:**
- Modify: `packages/db/src/schema/agent_learnings.ts`

- [ ] **Step 1: Add new columns**

Edit `packages/db/src/schema/agent_learnings.ts`. Add two columns to the table definition, after `recurrenceCount`:

```typescript
    tier: text("tier").notNull().default("warm"),
    lastAppliedAt: timestamp("last_applied_at", { withTimezone: true }),
```

- [ ] **Step 2: Add tier index**

Add to the indexes section (inside the third argument to `pgTable`):

```typescript
    tierIdx: index("agent_learnings_tier_idx").on(table.agentId, table.tier),
```

- [ ] **Step 3: Generate migration**

Run: `cd /Users/jasoneveraert/Projects/paperclip && export PATH="/opt/homebrew/bin:$PATH" && pnpm db:generate`

This creates a new SQL migration file in `packages/db/src/migrations/`.

- [ ] **Step 4: Verify migration file**

Check the generated migration adds `tier` (text, default 'warm') and `last_applied_at` (timestamptz, nullable) columns plus the index.

- [ ] **Step 5: Run tests**

Run: `export PATH="/opt/homebrew/bin:$PATH" && pnpm test:run`
Expected: All tests pass.

- [ ] **Step 6: Commit**

```bash
git add packages/db/src/schema/agent_learnings.ts packages/db/src/migrations/
git commit -m "feat: add tier and lastAppliedAt columns to agent_learnings

Tier tracks prompt injection priority (hot/warm/cold).
lastAppliedAt tracks when a learning was last used,
enabling time-based decay."
```

---

### Task 2: Add tier constants to shared package

**Files:**
- Modify: `packages/shared/src/constants.ts`

- [ ] **Step 1: Add LEARNING_TIERS constant**

Add after the `LEARNING_AREAS` constant (~line 668):

```typescript
export const LEARNING_TIERS = ["hot", "warm", "cold"] as const;
export type LearningTier = (typeof LEARNING_TIERS)[number];
```

- [ ] **Step 2: Export from shared index**

Check if constants auto-export or need explicit re-export in `packages/shared/src/index.ts`. If explicit, add `LEARNING_TIERS` and `LearningTier` to the constants export block.

- [ ] **Step 3: Update the create/update validators**

Edit `packages/shared/src/validators/agent-learning.ts`. Add `tier` as an optional field to both schemas:

```typescript
tier: z.enum(LEARNING_TIERS).optional(),
```

Import `LEARNING_TIERS` from `../constants.js`.

- [ ] **Step 4: Run tests**

Run: `export PATH="/opt/homebrew/bin:$PATH" && pnpm test:run`

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/constants.ts packages/shared/src/index.ts packages/shared/src/validators/agent-learning.ts
git commit -m "feat: add LEARNING_TIERS constant and validator support"
```

---

### Task 3: Update getForContext() to use tiers

**Files:**
- Modify: `server/src/services/agent-learnings.ts`

- [ ] **Step 1: Change getForContext to only return HOT tier**

Replace the current `getForContext` method (lines 88-103) with:

```typescript
    getForContext: (agentId: string) => {
      const priorityOrder = sql`CASE ${agentLearnings.priority}
        WHEN 'critical' THEN 0 WHEN 'high' THEN 1
        WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END`;
      return db
        .select()
        .from(agentLearnings)
        .where(
          and(
            eq(agentLearnings.agentId, agentId),
            eq(agentLearnings.tier, "hot"),
            sql`${agentLearnings.status} NOT IN ('archived')`,
          ),
        )
        .orderBy(priorityOrder, desc(agentLearnings.recurrenceCount))
        .limit(MAX_HOT_LEARNINGS);
    },
```

Also update the constant at the top:

```typescript
const MAX_HOT_LEARNINGS = 20;
```

Remove or keep the old `MAX_LEARNINGS_IN_CONTEXT` (it's no longer used).

- [ ] **Step 2: Add markApplied method**

Add a new method to the service that bumps `lastAppliedAt` when a learning is injected into a prompt. This is called by the heartbeat service after building the system prompt:

```typescript
    markApplied: (ids: string[]) => {
      if (ids.length === 0) return Promise.resolve();
      return db
        .update(agentLearnings)
        .set({ lastAppliedAt: new Date(), updatedAt: new Date() })
        .where(sql`${agentLearnings.id} IN (${sql.join(ids.map(id => sql`${id}`), sql`, `)})`);
    },
```

- [ ] **Step 3: Add auto-promotion logic**

Add a method that promotes WARM learnings to HOT when they hit 3+ recurrences:

```typescript
    promoteEligible: (agentId: string) => {
      return db
        .update(agentLearnings)
        .set({ tier: "hot", updatedAt: new Date() })
        .where(
          and(
            eq(agentLearnings.agentId, agentId),
            eq(agentLearnings.tier, "warm"),
            sql`${agentLearnings.recurrenceCount} >= 3`,
          ),
        )
        .returning();
    },
```

- [ ] **Step 4: Add decay logic**

Add a method that demotes learnings unused for 30+ days:

```typescript
    decayStale: () => {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      // HOT -> WARM (unused 30+ days)
      const demoteHot = db
        .update(agentLearnings)
        .set({ tier: "warm", updatedAt: new Date() })
        .where(
          and(
            eq(agentLearnings.tier, "hot"),
            sql`(${agentLearnings.lastAppliedAt} IS NULL OR ${agentLearnings.lastAppliedAt} < ${thirtyDaysAgo})`,
            sql`${agentLearnings.lastSeenAt} < ${thirtyDaysAgo}`,
          ),
        );
      // WARM -> COLD (unused 30+ days)
      const demoteWarm = db
        .update(agentLearnings)
        .set({ tier: "cold", updatedAt: new Date() })
        .where(
          and(
            eq(agentLearnings.tier, "warm"),
            sql`(${agentLearnings.lastAppliedAt} IS NULL OR ${agentLearnings.lastAppliedAt} < ${thirtyDaysAgo})`,
            sql`${agentLearnings.lastSeenAt} < ${thirtyDaysAgo}`,
          ),
        );
      return Promise.all([demoteHot, demoteWarm]);
    },
```

- [ ] **Step 5: Run tests**

Run: `export PATH="/opt/homebrew/bin:$PATH" && pnpm test:run`

- [ ] **Step 6: Commit**

```bash
git add server/src/services/agent-learnings.ts
git commit -m "feat: tiered learning memory -- HOT/WARM/COLD with promotion and decay

getForContext() now returns only HOT tier (max 20).
markApplied() tracks when learnings are used in prompts.
promoteEligible() auto-promotes WARM to HOT at 3+ recurrences.
decayStale() demotes unused learnings after 30 days."
```

---

## Chunk 2: Integration + Periodic Job

### Task 4: Wire markApplied into heartbeat prompt building

**Files:**
- Modify: `server/src/services/heartbeat.ts`

- [ ] **Step 1: Find where learnings are fetched for context**

Search heartbeat.ts for `getForContext` or `learnings`:

```bash
grep -n "getForContext\|learnings" server/src/services/heartbeat.ts | head -10
```

- [ ] **Step 2: After learnings are fetched, call markApplied**

After the line that fetches learnings (should look like `const learnings = await agentLearningService.getForContext(agent.id)`), add:

```typescript
    // Track that these learnings were injected into the prompt
    const learningIds = learnings.map((l) => l.id);
    await agentLearningService(db).markApplied(learningIds);
```

- [ ] **Step 3: After heartbeat completes, run promotion check**

After the heartbeat outcome is determined (near the auto-capture block), add:

```typescript
    // Auto-promote learnings that hit 3+ recurrences
    try {
      await agentLearningService(db).promoteEligible(agent.id);
    } catch { /* best effort */ }
```

- [ ] **Step 4: Run tests**

Run: `export PATH="/opt/homebrew/bin:$PATH" && pnpm test:run`

- [ ] **Step 5: Commit**

```bash
git add server/src/services/heartbeat.ts
git commit -m "feat: track learning application and auto-promote in heartbeat

After injecting learnings into prompt, mark them as applied.
After heartbeat completes, promote eligible WARM learnings to HOT."
```

---

### Task 5: Add periodic decay job

**Files:**
- Modify: `server/src/index.ts`

- [ ] **Step 1: Find the periodic timer section**

Look for the `setInterval` block that runs `tickTimers` and `reapOrphanedRuns` (~line 550-570).

- [ ] **Step 2: Add daily decay check**

Add a new interval (runs every 6 hours -- decay doesn't need to be frequent):

```typescript
    // Decay stale learnings every 6 hours (HOT -> WARM -> COLD after 30 days unused)
    setInterval(() => {
      void agentLearningService(db).decayStale()
        .catch((err) => {
          logger.error({ err }, "learning decay failed");
        });
    }, 6 * 60 * 60 * 1000);
```

Import `agentLearningService` at the top of the file if not already imported. Also import `db` -- check how other services access the database in index.ts.

- [ ] **Step 3: Run tests**

Run: `export PATH="/opt/homebrew/bin:$PATH" && pnpm test:run`

- [ ] **Step 4: Commit**

```bash
git add server/src/index.ts
git commit -m "feat: periodic decay job for stale learnings

Runs every 6 hours. Demotes HOT to WARM and WARM to COLD
for learnings not applied in 30+ days."
```

---

### Task 6: Update existing learnings to WARM tier (migration)

**Files:** None (API calls only)

New learnings default to WARM (from schema). Existing learnings that were previously injected (status `confirmed` or `promoted`) should start as WARM so they have a chance to earn HOT status through recurrence.

- [ ] **Step 1: After migration runs, set existing confirmed/promoted learnings to WARM**

This happens automatically since the schema default is `warm`. Verify:

```bash
curl -s "http://127.0.0.1:3100/api/agents/b9ecf192-f621-4629-9778-286beeff532d/learnings" | python3 -c "
import sys,json
learnings = json.load(sys.stdin)
for l in learnings[:5]:
    print(f'{l.get(\"tier\",\"none\"):5s} | {l[\"priority\"]:8s} | {l[\"recurrenceCount\"]}x | {l[\"body\"][:60]}')
print(f'Total: {len(learnings)}')
"
```

- [ ] **Step 2: Manually promote critical learnings to HOT**

Any learning with priority `critical` or recurrenceCount >= 3 should be HOT immediately:

```bash
# This will be done via API after migration
curl -s -X PATCH "http://127.0.0.1:3100/api/agent-learnings/{id}" \
  -H "Content-Type: application/json" \
  -d '{"tier": "hot"}'
```

Or add a one-time script to the migration.

---

## Verification

After all tasks complete:

- [ ] **V1: Schema** -- `agent_learnings` table has `tier` and `last_applied_at` columns
- [ ] **V2: HOT injection** -- Run a heartbeat, verify only HOT-tier learnings appear in system prompt (check run log)
- [ ] **V3: markApplied** -- After heartbeat, check that `last_applied_at` is updated for injected learnings
- [ ] **V4: Promotion** -- Create a WARM learning with recurrenceCount=3, run promoteEligible, verify it becomes HOT
- [ ] **V5: Decay** -- Create a HOT learning with lastAppliedAt 31 days ago, run decayStale, verify it becomes WARM
- [ ] **V6: All tests pass** -- `pnpm test:run`
