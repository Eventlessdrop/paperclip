/**
 * Persists child-process PIDs to disk so orphaned processes can be
 * reaped after a server restart. The in-memory `runningProcesses` Map
 * is lost when the server crashes; this file survives.
 *
 * File location: <instanceRoot>/running-pids.json
 * Format: { [runId]: { pid, processGroupId?, startedAt } }
 */
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { resolvePaperclipInstanceRoot } from "../home-paths.js";
import { logger } from "../middleware/logger.js";

// Local process-aliveness helpers. Not deduped to @paperclipai/adapter-utils
// because hermes-paperclip-adapter pins an older published version of that
// package (2026.325.0) without isTrackedProcessAlive exported; pnpm's
// workspace:* override for the published version does not cleanly resolve.
// See `.full-review/09-merge-resolution-report.md`.
function isAliveWithSignal(target: number): boolean {
  try {
    process.kill(target, 0);
    return true;
  } catch {
    return false;
  }
}

function isTrackedProcessAliveBase(input: {
  pid: number | null;
  processGroupId?: number | null;
}): boolean {
  if (
    process.platform !== "win32" &&
    typeof input.processGroupId === "number" &&
    input.processGroupId > 0 &&
    isAliveWithSignal(-input.processGroupId)
  ) {
    return true;
  }
  return typeof input.pid === "number" && input.pid > 0 ? isAliveWithSignal(input.pid) : false;
}

interface PidEntry {
  pid: number;
  processGroupId?: number | null;
  startedAt: string;
}

type PidFile = Record<string, PidEntry>;

let pidFilePath: string | null = null;

function getPidFilePath(): string {
  if (!pidFilePath) {
    pidFilePath = path.resolve(resolvePaperclipInstanceRoot(), "running-pids.json");
  }
  return pidFilePath;
}

// Validates the pidfile on read. Rejects entries with invalid shape or pid <= 0
// to defend against two failure modes:
//   - a half-written pidfile on crash (JSON.parse throws, return {})
//   - a tampered or corrupted entry with `pid: -1, processGroupId: -1`, which
//     on POSIX could trigger `process.kill(-1, sig)` broadcast-to-everyone.
async function readPidFile(): Promise<PidFile> {
  try {
    const raw = await fs.readFile(getPidFilePath(), "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: PidFile = {};
    for (const [runId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== "object") continue;
      const entry = value as Record<string, unknown>;
      const pid = typeof entry.pid === "number" ? entry.pid : Number.NaN;
      if (!Number.isFinite(pid) || pid <= 0) continue;
      const pgidRaw = entry.processGroupId;
      const processGroupId =
        typeof pgidRaw === "number" && Number.isFinite(pgidRaw) && pgidRaw > 0 ? pgidRaw : null;
      const startedAt = typeof entry.startedAt === "string" ? entry.startedAt : new Date(0).toISOString();
      out[runId] = { pid, processGroupId, startedAt };
    }
    return out;
  } catch {
    return {};
  }
}

// Atomic write: stage to a unique tmp file, then rename. Prevents partial writes
// from corrupting the pidfile if the process is SIGKILLed mid-write.
async function writePidFile(data: PidFile): Promise<void> {
  const filePath = getPidFilePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}-${Math.random()
    .toString(16)
    .slice(2)}`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpPath, filePath);
}

// Serializes all pidfile read-modify-write cycles across trackPid/untrackPid.
// Why: the pidfile is a single JSON document; concurrent RMW loses entries.
let writeQueue: Promise<void> = Promise.resolve();

function withPidFileLock<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  // Swallow the queue's view of rejections so one failure does not poison the chain.
  writeQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function trackPid(
  runId: string,
  pid: number,
  opts?: { processGroupId?: number | null },
): Promise<void> {
  return withPidFileLock(async () => {
    try {
      const data = await readPidFile();
      data[runId] = {
        pid,
        processGroupId: opts?.processGroupId ?? null,
        startedAt: new Date().toISOString(),
      };
      await writePidFile(data);
    } catch (err) {
      logger.warn(
        { err, runId, pid, processGroupId: opts?.processGroupId ?? null },
        "failed to write PID tracking entry",
      );
    }
  });
}

export async function untrackPid(runId: string): Promise<void> {
  return withPidFileLock(async () => {
    try {
      const data = await readPidFile();
      delete data[runId];
      await writePidFile(data);
    } catch (err) {
      logger.warn({ err, runId }, "failed to remove PID tracking entry");
    }
  });
}

// Thin adapter: PidEntry -> the structural {pid, processGroupId} shape the
// canonical helper in @paperclipai/adapter-utils expects. The canonical helper
// already enforces pid > 0 and processGroupId > 0 internally.
function isTrackedProcessAlive(entry: PidEntry): boolean {
  return isTrackedProcessAliveBase({
    pid: entry.pid,
    processGroupId: entry.processGroupId,
  });
}

function sendSignalToTrackedProcess(entry: PidEntry, signal: NodeJS.Signals): boolean {
  if (
    process.platform !== "win32" &&
    typeof entry.processGroupId === "number" &&
    entry.processGroupId > 0
  ) {
    try {
      process.kill(-entry.processGroupId, signal);
      return true;
    } catch {
      // Fall back to the direct PID if the group no longer exists.
    }
  }

  try {
    process.kill(entry.pid, signal);
    return true;
  } catch {
    return false;
  }
}

async function terminateTrackedProcess(entry: PidEntry, opts?: { forceAfterMs?: number }) {
  if (!sendSignalToTrackedProcess(entry, "SIGTERM")) return false;

  const deadline = Date.now() + (opts?.forceAfterMs ?? 2_000);
  while (Date.now() < deadline) {
    if (!isTrackedProcessAlive(entry)) {
      return true;
    }
    await delay(100);
  }

  if (!isTrackedProcessAlive(entry)) return true;
  return sendSignalToTrackedProcess(entry, "SIGKILL");
}

/**
 * Reads the PID file, checks each tracked process, and kills any that
 * are still alive (they are orphans from a previous server instance).
 * Returns the list of PIDs that were killed.
 */
export async function reapOrphanedProcesses(): Promise<{ killed: number[]; stale: string[] }> {
  const data = await readPidFile();
  const entries = Object.entries(data);
  if (entries.length === 0) return { killed: [], stale: [] };

  const killed: number[] = [];
  const stale: string[] = [];

  for (const [runId, entry] of entries) {
    if (isTrackedProcessAlive(entry)) {
      try {
        await terminateTrackedProcess(entry);
        killed.push(entry.pid);
        logger.warn(
          {
            runId,
            pid: entry.pid,
            processGroupId: entry.processGroupId ?? null,
            startedAt: entry.startedAt,
          },
          "killed orphaned tracked process from previous server instance",
        );
      } catch (err) {
        logger.warn(
          { err, runId, pid: entry.pid, processGroupId: entry.processGroupId ?? null },
          "failed to kill orphaned tracked process",
        );
      }
    } else {
      stale.push(runId);
    }
  }

  // Clear the PID file -- all tracked processes are now handled
  await writePidFile({});

  if (killed.length > 0 || stale.length > 0) {
    logger.info(
      { killedCount: killed.length, staleCount: stale.length, killedPids: killed },
      "startup orphan process reap complete",
    );
  }

  return { killed, stale };
}
