import { eq, and, ne, inArray, lt, gt } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { agentHealthState } from "@paperclipai/db";

// Backoff schedule constants (exported for tests and heartbeat integration)
export const MAX_RETRIES = 4;
export const BACKOFF_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

// Auto-clear threshold for stale transient backoff entries
export const STALE_TRANSIENT_BACKOFF_MS = 12 * 60 * 60 * 1000; // 12 hours

// Error codes that are clean exits -- do NOT increment failure counter
const CLEAN_EXIT_CODES = new Set(["no_work", "context_budget_abort", "server_restart"]);

// Transient error codes: LM Studio infrastructure issues that resolve on their own.
// Distinct from agent logic bugs (stuck_loop, endpoint_repetition) which need investigation.
const TRANSIENT_ERROR_CODES = new Set(["lmstudio_connection_error", "lmstudio_api_error"]);

// Sentinel agentId for global LM Studio connection backoff (RERR-04)
const GLOBAL_SENTINEL = "global";

export type BackoffGate =
  | { backoffUntil: Date; reason: "error_backoff" | "max_retries_exceeded" }
  | null;

/**
 * Record the outcome of an agent heartbeat run.
 *
 * On failure: increments consecutiveFailures and applies backoff schedule.
 * On success: resets all backoff state.
 * Clean exits (no_work, context_budget_abort, server_restart): no-op.
 * lmstudio_connection_error: also sets global sentinel row backoff.
 */
export async function recordRunOutcome(
  db: Db,
  agentId: string,
  companyId: string,
  outcome: "success" | "failed",
  errorCode: string | undefined,
): Promise<void> {
  // Clean exits do not count as failures
  if (errorCode !== undefined && CLEAN_EXIT_CODES.has(errorCode)) {
    return;
  }

  if (outcome === "success") {
    await upsertHealthState(db, agentId, companyId, {
      consecutiveFailures: 0,
      backoffUntil: null,
      maxRetriesExceeded: 0,
      lastErrorCode: null,
    });
    return;
  }

  // Failure path: read current state to compute new values
  const existing = await db
    .select()
    .from(agentHealthState)
    .where(eq(agentHealthState.agentId, agentId))
    .then((rows) => rows[0] ?? null);

  const currentFailures = existing?.consecutiveFailures ?? 0;
  const newFailures = currentFailures + 1;

  let backoffUntil: Date | null = null;
  let maxRetriesExceeded = 0;

  if (newFailures > MAX_RETRIES) {
    // 5th+ failure: permanent gate until cleared manually
    maxRetriesExceeded = 1;
    backoffUntil = null;
  } else if (newFailures > 1) {
    // 2nd-4th failure: apply backoff window
    backoffUntil = new Date(Date.now() + BACKOFF_INTERVAL_MS);
  }
  // 1st failure: immediate retry (backoffUntil stays null)

  await upsertHealthState(db, agentId, companyId, {
    consecutiveFailures: newFailures,
    backoffUntil,
    maxRetriesExceeded,
    lastErrorCode: errorCode ?? null,
  });

  // Global LM Studio backoff (RERR-04) -- connection errors AND API errors
  // (500/502 from LM Studio affects all agents sharing the same server)
  if (errorCode === "lmstudio_connection_error" || errorCode === "lmstudio_api_error") {
    await upsertHealthState(db, GLOBAL_SENTINEL, null, {
      consecutiveFailures: 1,
      backoffUntil: new Date(Date.now() + BACKOFF_INTERVAL_MS),
      maxRetriesExceeded: 0,
      lastErrorCode: errorCode,
    });
  }
}

/**
 * Check whether an agent is currently gated by backoff.
 *
 * Returns null if the agent can run immediately.
 * Returns BackoffGate info if the agent must wait.
 */
export async function getBackoffGate(db: Db, agentId: string): Promise<BackoffGate> {
  const row = await db
    .select()
    .from(agentHealthState)
    .where(eq(agentHealthState.agentId, agentId))
    .then((rows) => rows[0] ?? null);

  if (!row) return null;

  // Dynamic gate: compare current consecutive failures against MAX_RETRIES.
  // Uses the live constant, not the sticky flag, so raising MAX_RETRIES
  // automatically un-gates agents whose failure count is below the new threshold.
  if (row.consecutiveFailures > MAX_RETRIES) {
    return { backoffUntil: new Date(0), reason: "max_retries_exceeded" };
  }

  if (!row.backoffUntil) return null;

  const now = Date.now();
  if (row.backoffUntil.getTime() <= now) return null;

  return { backoffUntil: row.backoffUntil, reason: "error_backoff" };
}

/**
 * Clear all backoff state for an agent so it can run immediately.
 * No-op if the agent has no health state row.
 */
export async function clearAgentBackoff(db: Db, agentId: string): Promise<void> {
  await db
    .update(agentHealthState)
    .set({
      consecutiveFailures: 0,
      backoffUntil: null,
      maxRetriesExceeded: 0,
      lastErrorCode: null,
      updatedAt: new Date(),
    })
    .where(eq(agentHealthState.agentId, agentId));
}

/**
 * Returns true if the agent has exceeded max retries and requires human intervention.
 */
export async function isMaxRetriesExceeded(db: Db, agentId: string): Promise<boolean> {
  const row = await db
    .select()
    .from(agentHealthState)
    .where(eq(agentHealthState.agentId, agentId))
    .then((rows) => rows[0] ?? null);

  return row?.maxRetriesExceeded === 1;
}

/**
 * Auto-clear backoff state for agents whose last failure was a transient
 * LM Studio error and whose backoff is older than STALE_TRANSIENT_BACKOFF_MS.
 *
 * This prevents agents from being permanently stuck after transient infrastructure
 * issues (e.g., LM Studio restart, network blip) without requiring human intervention.
 *
 * Does NOT clear non-transient errors (stuck_loop, endpoint_repetition, etc.)
 * because those indicate agent logic issues that need investigation.
 *
 * Does NOT clear the global sentinel row (agentId="global").
 *
 * Returns the number of rows cleared.
 */
export async function clearStaleTransientBackoff(db: Db): Promise<number> {
  const cutoff = new Date(Date.now() - STALE_TRANSIENT_BACKOFF_MS);

  const result = await db
    .update(agentHealthState)
    .set({
      consecutiveFailures: 0,
      backoffUntil: null,
      maxRetriesExceeded: 0,
      lastErrorCode: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        ne(agentHealthState.agentId, GLOBAL_SENTINEL),
        inArray(agentHealthState.lastErrorCode, [...TRANSIENT_ERROR_CODES]),
        lt(agentHealthState.updatedAt, cutoff),
        gt(agentHealthState.consecutiveFailures, 0),
      ),
    )
    .returning({ agentId: agentHealthState.agentId });

  return result.length;
}

// Internal helper: upsert agent health state row
async function upsertHealthState(
  db: Db,
  agentId: string,
  companyId: string | null,
  fields: {
    consecutiveFailures: number;
    backoffUntil: Date | null;
    maxRetriesExceeded: number;
    lastErrorCode: string | null;
  },
): Promise<void> {
  const now = new Date();
  await db
    .insert(agentHealthState)
    .values({
      agentId,
      companyId,
      consecutiveFailures: fields.consecutiveFailures,
      backoffUntil: fields.backoffUntil,
      maxRetriesExceeded: fields.maxRetriesExceeded,
      lastErrorCode: fields.lastErrorCode,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: agentHealthState.agentId,
      set: {
        consecutiveFailures: fields.consecutiveFailures,
        backoffUntil: fields.backoffUntil,
        maxRetriesExceeded: fields.maxRetriesExceeded,
        lastErrorCode: fields.lastErrorCode,
        updatedAt: now,
      },
    });
}
