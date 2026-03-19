import { api } from "./client";

export interface PlatformSettings {
  id: string;
  localMode: boolean;
  globalMaxConcurrentRuns: number;
  workingHoursEnabled: boolean;
  workingHoursStart: string | null;
  workingHoursEnd: string | null;
  workingHoursTimezone: string | null;
  updatedAt: string;
}

export const settingsApi = {
  get: () => api.get<PlatformSettings>("/settings"),
  update: (body: Partial<Omit<PlatformSettings, "id" | "updatedAt">>) =>
    api.patch<PlatformSettings>("/settings", body),
};
