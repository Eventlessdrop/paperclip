import * as p from "@clack/prompts";
import pc from "picocolors";
import type { Command } from "commander";
import { addCommonClientOptions, resolveCommandContext, type BaseClientOptions } from "./client/common.js";

interface PlatformSettingsResponse {
  localMode: boolean;
  globalMaxConcurrentRuns: number;
  workingHoursEnabled: boolean;
  workingHoursStart: string | null;
  workingHoursEnd: string | null;
  workingHoursTimezone: string | null;
  updatedAt: string;
}

interface SettingsOptions extends BaseClientOptions {
  localMode?: string;
  maxConcurrent?: number;
  workingHours?: string;
  workingHoursStart?: string;
  workingHoursEnd?: string;
  timezone?: string;
  interactive?: boolean;
}

export function registerSettingsCommand(program: Command) {
  const cmd = program
    .command("settings")
    .description("View or update platform-wide settings (Local Mode, working hours, concurrency)");

  addCommonClientOptions(cmd);

  cmd
    .option("--local-mode <on|off>", "Toggle sequential execution mode")
    .option("--max-concurrent <n>", "Set global max concurrent heartbeat runs", (v) => Number(v))
    .option("--working-hours <on|off>", "Toggle platform working hours")
    .option("--working-hours-start <HH:MM>", "Working hours start time")
    .option("--working-hours-end <HH:MM>", "Working hours end time")
    .option("--timezone <tz>", "Working hours timezone (e.g., UTC)")
    .option("-i, --interactive", "Interactive settings editor")
    .action(async (opts: SettingsOptions) => {
      const { api, json } = resolveCommandContext(opts);

      const current = await api.get<PlatformSettingsResponse>("/api/settings");
      if (!current) {
        console.error(pc.red("Failed to fetch platform settings"));
        process.exit(1);
      }

      const hasUpdates =
        opts.localMode !== undefined ||
        opts.maxConcurrent !== undefined ||
        opts.workingHours !== undefined ||
        opts.workingHoursStart !== undefined ||
        opts.workingHoursEnd !== undefined ||
        opts.timezone !== undefined;

      // Flag-based updates
      if (hasUpdates) {
        const body: Record<string, unknown> = {};
        if (opts.localMode !== undefined) body.localMode = opts.localMode === "on";
        if (opts.maxConcurrent !== undefined) body.globalMaxConcurrentRuns = opts.maxConcurrent;
        if (opts.workingHours !== undefined) body.workingHoursEnabled = opts.workingHours === "on";
        if (opts.workingHoursStart !== undefined) body.workingHoursStart = opts.workingHoursStart;
        if (opts.workingHoursEnd !== undefined) body.workingHoursEnd = opts.workingHoursEnd;
        if (opts.timezone !== undefined) body.workingHoursTimezone = opts.timezone;

        const updated = await api.patch<PlatformSettingsResponse>("/api/settings", body);

        if (json) {
          console.log(JSON.stringify(updated, null, 2));
        } else {
          printSettings(updated!);
        }
        return;
      }

      // Interactive mode
      if (opts.interactive) {
        p.intro(pc.bold("Paperclip Platform Settings"));

        const localMode = await p.confirm({
          message: "Enable Local Mode? (sequential execution)",
          initialValue: current.localMode,
        });
        if (p.isCancel(localMode)) { p.cancel("Unchanged."); return; }

        const workingHoursEnabled = await p.confirm({
          message: "Enable working hours? (heartbeats only fire during a time window)",
          initialValue: current.workingHoursEnabled,
        });
        if (p.isCancel(workingHoursEnabled)) { p.cancel("Unchanged."); return; }

        let whStart = current.workingHoursStart ?? "23:00";
        let whEnd = current.workingHoursEnd ?? "06:00";
        let whTz = current.workingHoursTimezone ?? "UTC";

        if (workingHoursEnabled) {
          const startResult = await p.text({
            message: "Start time (HH:MM):",
            initialValue: whStart,
          });
          if (p.isCancel(startResult)) { p.cancel("Unchanged."); return; }
          whStart = startResult;

          const endResult = await p.text({
            message: "End time (HH:MM):",
            initialValue: whEnd,
          });
          if (p.isCancel(endResult)) { p.cancel("Unchanged."); return; }
          whEnd = endResult;

          const tzResult = await p.text({
            message: "Timezone:",
            initialValue: whTz,
          });
          if (p.isCancel(tzResult)) { p.cancel("Unchanged."); return; }
          whTz = tzResult;
        }

        await api.patch("/api/settings", {
          localMode,
          globalMaxConcurrentRuns: localMode ? 1 : current.globalMaxConcurrentRuns,
          workingHoursEnabled,
          workingHoursStart: whStart,
          workingHoursEnd: whEnd,
          workingHoursTimezone: whTz,
        });

        p.outro(pc.green("Settings saved."));
        return;
      }

      // Display current settings
      if (json) {
        console.log(JSON.stringify(current, null, 2));
      } else {
        printSettings(current);
      }
    });
}

function printSettings(s: PlatformSettingsResponse) {
  console.log(pc.bold("\nPaperclip Platform Settings\n"));
  console.log(
    `  Local Mode:       ${s.localMode ? pc.green("ON") + " (sequential)" : pc.yellow("OFF") + " (concurrent)"}`,
  );
  console.log(`  Max Concurrent:   ${s.globalMaxConcurrentRuns}`);
  console.log(
    `  Working Hours:    ${s.workingHoursEnabled ? pc.green("ON") + ` (${s.workingHoursStart}-${s.workingHoursEnd} ${s.workingHoursTimezone})` : pc.dim("OFF")}`,
  );
  console.log(`  Updated:          ${new Date(s.updatedAt).toLocaleString()}`);
  console.log();
}
