/**
 * Persists child-process PIDs to disk so orphaned processes can be
 * reaped after a server restart. The in-memory `runningProcesses` Map
 * is lost when the server crashes; this file survives.
 *
 * File location: <instanceRoot>/running-pids.json
 * Format: { [runId]: { pid, startedAt } }
 */
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { resolvePaperclipInstanceRoot } from "../home-paths.js";
import { logger } from "../middleware/logger.js";

interface PidEntry {
  pid: number;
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

async function readPidFile(): Promise<PidFile> {
  try {
    const raw = await fs.readFile(getPidFilePath(), "utf-8");
    return JSON.parse(raw) as PidFile;
  } catch {
    return {};
  }
}

async function writePidFile(data: PidFile): Promise<void> {
  const filePath = getPidFilePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

export async function trackPid(runId: string, pid: number): Promise<void> {
  try {
    const data = await readPidFile();
    data[runId] = { pid, startedAt: new Date().toISOString() };
    await writePidFile(data);
  } catch (err) {
    logger.warn({ err, runId, pid }, "failed to write PID tracking entry");
  }
}

export async function untrackPid(runId: string): Promise<void> {
  try {
    const data = await readPidFile();
    delete data[runId];
    await writePidFile(data);
  } catch (err) {
    logger.warn({ err, runId }, "failed to remove PID tracking entry");
  }
}

function isProcessAlive(pid: number): boolean {
  try {
    // Signal 0 checks if the process exists without sending a real signal
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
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
    if (isProcessAlive(entry.pid)) {
      try {
        process.kill(entry.pid, "SIGTERM");
        killed.push(entry.pid);
        logger.warn(
          { runId, pid: entry.pid, startedAt: entry.startedAt },
          "killed orphaned child process from previous server instance",
        );
      } catch (err) {
        logger.warn({ err, runId, pid: entry.pid }, "failed to kill orphaned process");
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
