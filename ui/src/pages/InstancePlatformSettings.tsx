import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Monitor, Cloud, Clock, Save } from "lucide-react";
import { settingsApi, type PlatformSettings } from "../api/settings";
import { Button } from "@/components/ui/button";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { cn } from "../lib/utils";

export function InstancePlatformSettings() {
  const { setBreadcrumbs } = useBreadcrumbs();
  const queryClient = useQueryClient();

  useEffect(() => {
    setBreadcrumbs([
      { label: "Instance Settings" },
      { label: "Platform" },
    ]);
  }, [setBreadcrumbs]);

  const { data: settings, isLoading, error } = useQuery({
    queryKey: ["platform-settings"],
    queryFn: () => settingsApi.get(),
  });

  const [localMode, setLocalMode] = useState(true);
  const [maxConcurrent, setMaxConcurrent] = useState(1);
  const [workingHoursEnabled, setWorkingHoursEnabled] = useState(false);
  const [workingHoursStart, setWorkingHoursStart] = useState("23:00");
  const [workingHoursEnd, setWorkingHoursEnd] = useState("06:00");
  const [workingHoursTimezone, setWorkingHoursTimezone] = useState("UTC");

  useEffect(() => {
    if (!settings) return;
    setLocalMode(settings.localMode);
    setMaxConcurrent(settings.globalMaxConcurrentRuns);
    setWorkingHoursEnabled(settings.workingHoursEnabled);
    setWorkingHoursStart(settings.workingHoursStart ?? "23:00");
    setWorkingHoursEnd(settings.workingHoursEnd ?? "06:00");
    setWorkingHoursTimezone(settings.workingHoursTimezone ?? "UTC");
  }, [settings]);

  const dirty =
    !!settings &&
    (localMode !== settings.localMode ||
      maxConcurrent !== settings.globalMaxConcurrentRuns ||
      workingHoursEnabled !== settings.workingHoursEnabled ||
      workingHoursStart !== (settings.workingHoursStart ?? "23:00") ||
      workingHoursEnd !== (settings.workingHoursEnd ?? "06:00") ||
      workingHoursTimezone !== (settings.workingHoursTimezone ?? "UTC"));

  const mutation = useMutation({
    mutationFn: (data: Partial<PlatformSettings>) => settingsApi.update(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-settings"] });
    },
  });

  function handleSave() {
    mutation.mutate({
      localMode,
      globalMaxConcurrentRuns: localMode ? 1 : maxConcurrent,
      workingHoursEnabled,
      workingHoursStart,
      workingHoursEnd,
      workingHoursTimezone,
    });
  }

  if (isLoading) {
    return <div className="text-sm text-muted-foreground">Loading platform settings...</div>;
  }

  if (error) {
    return (
      <div className="text-sm text-destructive">
        {error instanceof Error ? error.message : "Failed to load platform settings."}
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {localMode ? (
            <Monitor className="h-5 w-5 text-muted-foreground" />
          ) : (
            <Cloud className="h-5 w-5 text-muted-foreground" />
          )}
          <h1 className="text-lg font-semibold">Platform</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Controls how heartbeat runs are scheduled across all companies and agents.
        </p>
      </div>

      {/* Execution Mode */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold">Local Mode</h2>
            <p className="max-w-2xl text-sm text-muted-foreground">
              {localMode
                ? "Agents run one at a time (sequential). Best for single-GPU / local LLM setups."
                : "Agents run concurrently. Use when agents connect to separate LLM providers or cloud APIs."}
            </p>
          </div>
          <button
            type="button"
            aria-label="Toggle local mode"
            disabled={mutation.isPending}
            className={cn(
              "relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              localMode ? "bg-green-600" : "bg-muted",
            )}
            onClick={() => setLocalMode(!localMode)}
          >
            <span
              className={cn(
                "inline-block h-4.5 w-4.5 rounded-full bg-white transition-transform",
                localMode ? "translate-x-6" : "translate-x-0.5",
              )}
            />
          </button>
        </div>

        {!localMode && (
          <div className="space-y-1 pt-2 border-t border-border/50">
            <label className="text-sm font-medium">Max Concurrent Runs</label>
            <input
              type="number"
              min={1}
              max={10}
              value={maxConcurrent}
              onChange={(e) => setMaxConcurrent(Math.max(1, Number(e.target.value)))}
              className="w-24 px-3 py-1.5 text-sm border border-border rounded-md bg-background"
            />
            <p className="text-xs text-muted-foreground">
              Maximum heartbeat runs executing simultaneously across all companies.
            </p>
          </div>
        )}
      </section>

      {/* Working Hours */}
      {localMode && (
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">Working Hours</h2>
              </div>
              <p className="max-w-2xl text-sm text-muted-foreground">
                {workingHoursEnabled
                  ? "Heartbeats only fire during the configured window."
                  : "Heartbeats can fire at any time. Enable to restrict to a time window."}
              </p>
            </div>
            <button
              type="button"
              aria-label="Toggle working hours"
              disabled={mutation.isPending}
              className={cn(
                "relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                workingHoursEnabled ? "bg-green-600" : "bg-muted",
              )}
              onClick={() => setWorkingHoursEnabled(!workingHoursEnabled)}
            >
              <span
                className={cn(
                  "inline-block h-4.5 w-4.5 rounded-full bg-white transition-transform",
                  workingHoursEnabled ? "translate-x-6" : "translate-x-0.5",
                )}
              />
            </button>
          </div>

          {workingHoursEnabled && (
            <div className="grid grid-cols-3 gap-4 pt-2 border-t border-border/50">
              <div className="space-y-1">
                <label className="text-sm font-medium">Start</label>
                <input
                  type="time"
                  value={workingHoursStart}
                  onChange={(e) => setWorkingHoursStart(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-border rounded-md bg-background"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">End</label>
                <input
                  type="time"
                  value={workingHoursEnd}
                  onChange={(e) => setWorkingHoursEnd(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-border rounded-md bg-background"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Timezone</label>
                <input
                  type="text"
                  value={workingHoursTimezone}
                  onChange={(e) => setWorkingHoursTimezone(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-border rounded-md bg-background"
                  placeholder="UTC"
                />
              </div>
            </div>
          )}
        </section>
      )}

      {/* Status summary */}
      <section className="rounded-xl border border-border bg-muted/30 p-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Mode:</span>{" "}
            <span className={localMode ? "text-green-500 font-medium" : "text-yellow-500 font-medium"}>
              {localMode ? "Local (Sequential)" : "Cloud (Concurrent)"}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Max Concurrent:</span>{" "}
            <span className="font-medium">{localMode ? 1 : maxConcurrent}</span>
          </div>
          {localMode && (
            <div className="col-span-2">
              <span className="text-muted-foreground">Working Hours:</span>{" "}
              <span className="font-medium">
                {workingHoursEnabled
                  ? `${workingHoursStart} - ${workingHoursEnd} ${workingHoursTimezone}`
                  : "Always (no restriction)"}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Save */}
      {dirty && (
        <Button onClick={handleSave} disabled={mutation.isPending} className="gap-2">
          <Save className="w-4 h-4" />
          {mutation.isPending ? "Saving..." : "Save Changes"}
        </Button>
      )}

      {mutation.isSuccess && !dirty && (
        <p className="text-sm text-green-500">Settings saved.</p>
      )}
    </div>
  );
}
