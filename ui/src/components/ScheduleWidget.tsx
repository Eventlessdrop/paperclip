import { useMemo } from "react";
import { Link } from "@/lib/router";
import type { Agent, HeartbeatRun } from "@paperclipai/shared";

interface ScheduleEntry {
  agentId: string;
  agentName: string;
  scheduledMinute: number;
  scheduledTime: string;
  status: "done" | "running" | "scheduled" | "failed";
  durationSec: number | null;
}

interface ScheduleWidgetProps {
  agents: Agent[];
  runs: HeartbeatRun[];
  companyPrefix: string;
}

function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function addMinutes(hhmm: string, offset: number): string {
  const total = (parseHHMM(hhmm) + offset) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function isWithinWindow(nowMinutes: number, startMin: number, endMin: number): boolean {
  if (startMin <= endMin) return nowMinutes >= startMin && nowMinutes < endMin;
  return nowMinutes >= startMin || nowMinutes < endMin;
}

function getCurrentMinutesInTz(tz: string): number {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz || undefined,
    });
    const parts = formatter.formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return h * 60 + m;
  } catch {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }
}

const STATUS_COLORS: Record<string, string> = {
  done: "bg-green-500",
  running: "bg-blue-500",
  scheduled: "bg-neutral-600",
  failed: "bg-red-500",
};

const STATUS_TEXT_COLORS: Record<string, string> = {
  done: "text-green-500/50",
  running: "text-blue-500/50",
  scheduled: "text-muted-foreground/40",
  failed: "text-red-500/50",
};

export function ScheduleWidget({ agents, runs, companyPrefix }: ScheduleWidgetProps) {
  const schedule = useMemo(() => {
    const entries: ScheduleEntry[] = [];
    let windowStart = "";
    let windowEnd = "";
    let windowTz = "";

    for (const agent of agents) {
      const rc = (agent.runtimeConfig ?? {}) as Record<string, unknown>;
      const hb = (rc.heartbeat ?? {}) as Record<string, unknown>;
      const start = String(hb.workingHoursStart ?? "");
      const end = String(hb.workingHoursEnd ?? "");
      const tz = String(hb.workingHoursTimezone ?? "");
      const offset = Number(hb.workingHoursOffset ?? 0);
      const enabled = hb.enabled !== false;

      if (!start || !end || !enabled) continue;
      if (!windowStart) { windowStart = start; windowEnd = end; windowTz = tz; }

      const scheduledTime = addMinutes(start, Math.max(0, offset));
      const scheduledMinute = parseHHMM(scheduledTime);

      const agentRuns = runs
        .filter((r) => r.agentId === agent.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const lastRun = agentRuns[0];

      let status: ScheduleEntry["status"] = "scheduled";
      let durationSec: number | null = null;

      if (lastRun) {
        if (lastRun.status === "running" || lastRun.status === "queued") {
          status = "running";
        } else if (lastRun.status === "succeeded") {
          status = "done";
          if (lastRun.startedAt && lastRun.finishedAt) {
            durationSec = Math.round(
              (new Date(lastRun.finishedAt).getTime() - new Date(lastRun.startedAt).getTime()) / 1000,
            );
          }
        } else if (lastRun.status === "failed" || lastRun.status === "timed_out") {
          status = "failed";
        }
      }

      entries.push({ agentId: agent.id, agentName: agent.name, scheduledMinute, scheduledTime, status, durationSec });
    }

    entries.sort((a, b) => {
      const startMin = parseHHMM(windowStart);
      const aOffset = (a.scheduledMinute - startMin + 1440) % 1440;
      const bOffset = (b.scheduledMinute - startMin + 1440) % 1440;
      return aOffset - bOffset;
    });

    const doneCount = entries.filter((e) => e.status === "done").length;
    const nowMinutes = windowTz ? getCurrentMinutesInTz(windowTz) : new Date().getHours() * 60 + new Date().getMinutes();
    const startMin = parseHHMM(windowStart);
    const endMin = parseHHMM(windowEnd);
    const isLive = windowStart ? isWithinWindow(nowMinutes, startMin, endMin) : false;

    return { entries, windowStart, windowEnd, windowTz, doneCount, isLive, nowMinutes, startMin };
  }, [agents, runs]);

  if (schedule.entries.length === 0) return null;

  const { entries, windowStart, windowEnd, windowTz, doneCount, isLive, nowMinutes, startMin } = schedule;
  const nowScheduledMinute = (nowMinutes - startMin + 1440) % 1440;
  const tzLabel = windowTz ? windowTz.split("/").pop()?.replace("_", " ") ?? windowTz : "";

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="text-sm font-medium">
            {isLive ? "Tonight's Schedule" : `Last Night's Results -- ${new Date(Date.now() - 86400000).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
          </div>
          <div className="text-xs text-muted-foreground">
            {windowStart} - {windowEnd} {tzLabel}
          </div>
        </div>
        <div className="text-[11px] text-green-500 bg-green-500/10 px-2 py-0.5 rounded-full">
          {doneCount}/{entries.length} done
        </div>
      </div>

      <div className="space-y-0.5">
        {entries.map((entry, idx) => {
          const entryOffset = (entry.scheduledMinute - startMin + 1440) % 1440;
          const prevEntry = idx > 0 ? entries[idx - 1] : null;
          const prevOffset = prevEntry ? (prevEntry.scheduledMinute - startMin + 1440) % 1440 : -1;
          const showNowBefore = isLive && nowScheduledMinute > prevOffset && nowScheduledMinute <= entryOffset;

          return (
            <div key={entry.agentId}>
              {showNowBefore && (
                <div className="flex items-center gap-1 py-0.5">
                  <span className="text-[9px] text-amber-500 w-8 text-right">now</span>
                  <div className="flex-1 border-t border-dashed border-amber-500/40" />
                </div>
              )}
              <Link
                to={`/${companyPrefix}/agents/${entry.agentId}`}
                className="flex items-center gap-2 py-1 hover:bg-accent/50 rounded px-1 -mx-1 transition-colors"
              >
                <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${STATUS_COLORS[entry.status]}`} />
                <span className="text-[11px] text-foreground/80 w-28 truncate" title={entry.agentName}>{entry.agentName}</span>
                <span className="text-[10px] text-muted-foreground w-10">{entry.scheduledTime}</span>
                <span className={`text-[10px] ${STATUS_TEXT_COLORS[entry.status]}`}>
                  {entry.status === "done" && entry.durationSec != null
                    ? `${Math.floor(entry.durationSec / 60)}m ${entry.durationSec % 60}s`
                    : entry.status === "running"
                      ? "running..."
                      : entry.status === "failed"
                        ? "failed"
                        : ""}
                </span>
              </Link>
            </div>
          );
        })}
      </div>

      <div className="flex gap-3 mt-3 pt-2 border-t border-border text-[10px] text-muted-foreground">
        <span><span className="text-green-500">&#9679;</span> done</span>
        <span><span className="text-blue-500">&#9679;</span> running</span>
        <span><span className="text-neutral-600">&#9679;</span> scheduled</span>
        <span><span className="text-red-500">&#9679;</span> failed</span>
      </div>
    </div>
  );
}
