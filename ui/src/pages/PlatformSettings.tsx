import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@/lib/router";
import { settingsApi, type PlatformSettings } from "../api/settings";
import { Button } from "@/components/ui/button";
import { ToggleField } from "../components/agent-config-primitives";
import { Monitor, Cloud, Clock, Save, X } from "lucide-react";

export function PlatformSettingsPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: settings, isLoading } = useQuery({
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

  function handleClose() {
    // Navigate back to the last company the user was viewing
    // The company ID is stored in localStorage by CompanyContext
    const savedCompanyId = localStorage.getItem("paperclip.selectedCompanyId");
    if (savedCompanyId) {
      // We need the prefix, not the ID. Just go back in history.
      navigate(-1);
    } else {
      navigate("/");
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse h-6 w-48 bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b border-border px-6 h-12 flex items-center">
        <h1 className="text-sm font-semibold uppercase tracking-wider flex-1">Platform Settings</h1>
        <Button variant="ghost" size="icon-sm" onClick={handleClose} aria-label="Close settings">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="p-6 max-w-2xl space-y-8 mx-auto">
        {/* Execution Mode */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            {localMode ? (
              <Monitor className="w-5 h-5 text-muted-foreground" />
            ) : (
              <Cloud className="w-5 h-5 text-muted-foreground" />
            )}
            <div>
              <h2 className="text-lg font-semibold">Execution Mode</h2>
              <p className="text-sm text-muted-foreground">
                Controls how heartbeat runs are scheduled across all companies and agents.
              </p>
            </div>
          </div>

          <div className="border border-border rounded-lg p-4 space-y-4">
            <ToggleField
              label="Local Mode"
              hint={
                localMode
                  ? "Agents run one at a time (sequential). Best for single-GPU / local LLM setups."
                  : "Agents run concurrently. Use when agents connect to separate LLM providers or cloud APIs."
              }
              checked={localMode}
              onChange={setLocalMode}
            />

            {!localMode && (
              <div className="space-y-1">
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
          </div>
        </section>

        {/* Working Hours */}
        {localMode && (
          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-muted-foreground" />
              <div>
                <h2 className="text-lg font-semibold">Working Hours</h2>
                <p className="text-sm text-muted-foreground">
                  Restrict heartbeats to a time window when the local model is loaded.
                </p>
              </div>
            </div>

            <div className="border border-border rounded-lg p-4 space-y-4">
              <ToggleField
                label="Enable Working Hours"
                hint={
                  workingHoursEnabled
                    ? "Heartbeats only fire during the configured window."
                    : "Heartbeats can fire at any time."
                }
                checked={workingHoursEnabled}
                onChange={setWorkingHoursEnabled}
              />

              {workingHoursEnabled && (
                <div className="grid grid-cols-3 gap-4">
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
            </div>
          </section>
        )}

        {/* Status */}
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground">Current Status</h3>
          <div className="border border-border rounded-lg p-4 bg-muted/30">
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
    </div>
  );
}
