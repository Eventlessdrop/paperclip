import { Router } from "express";
import { eq } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { platformSettings, type PlatformIntegrations } from "@paperclipai/db";

export function settingsRoutes(db: Db) {
  const router = Router();

  // Ensure the default settings row exists
  async function ensureDefaultSettings() {
    const existing = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.id, "global"))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(platformSettings).values({
        id: "global",
        localMode: true,
        globalMaxConcurrentRuns: 1,
        integrations: {},
      });
    }
  }

  router.get("/settings", async (_req, res) => {
    await ensureDefaultSettings();
    const [settings] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.id, "global"))
      .limit(1);

    res.json(settings);
  });

  router.patch("/settings", async (req, res) => {
    await ensureDefaultSettings();

    const updates: Record<string, unknown> = {};

    if (typeof req.body.localMode === "boolean") {
      updates.localMode = req.body.localMode;
      if (req.body.localMode && !req.body.globalMaxConcurrentRuns) {
        updates.globalMaxConcurrentRuns = 1;
      }
    }

    if (typeof req.body.globalMaxConcurrentRuns === "number") {
      updates.globalMaxConcurrentRuns = Math.max(1, Math.floor(req.body.globalMaxConcurrentRuns));
    }

    // Working hours fields
    if (typeof req.body.workingHoursEnabled === "boolean") {
      updates.workingHoursEnabled = req.body.workingHoursEnabled;
    }
    if (typeof req.body.workingHoursStart === "string") {
      updates.workingHoursStart = req.body.workingHoursStart;
    }
    if (typeof req.body.workingHoursEnd === "string") {
      updates.workingHoursEnd = req.body.workingHoursEnd;
    }
    if (typeof req.body.workingHoursTimezone === "string") {
      updates.workingHoursTimezone = req.body.workingHoursTimezone;
    }

    // Merge integrations (deep merge with existing)
    if (req.body.integrations && typeof req.body.integrations === "object") {
      const [current] = await db
        .select({ integrations: platformSettings.integrations })
        .from(platformSettings)
        .where(eq(platformSettings.id, "global"))
        .limit(1);

      const existing = (current?.integrations ?? {}) as PlatformIntegrations;
      updates.integrations = { ...existing, ...req.body.integrations };
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "No valid fields to update" });
      return;
    }

    const [updated] = await db
      .update(platformSettings)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(platformSettings.id, "global"))
      .returning();

    res.json(updated);
  });

  return router;
}
