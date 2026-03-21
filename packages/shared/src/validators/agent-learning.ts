import { z } from "zod";
import { LEARNING_TYPES, LEARNING_STATUSES, LEARNING_AREAS, LEARNING_TIERS } from "../constants.js";

export const createAgentLearningSchema = z.object({
  type: z.enum(LEARNING_TYPES),
  area: z.enum(LEARNING_AREAS).optional().default("general"),
  priority: z.enum(["critical", "high", "medium", "low"]).optional().default("medium"),
  body: z.string().min(1).max(2000),
  sourceIssueId: z.string().uuid().optional().nullable(),
  sourceRunId: z.string().uuid().optional().nullable(),
});

export type CreateAgentLearning = z.infer<typeof createAgentLearningSchema>;

export const updateAgentLearningSchema = z.object({
  status: z.enum(LEARNING_STATUSES).optional(),
  body: z.string().min(1).max(2000).optional(),
  priority: z.enum(["critical", "high", "medium", "low"]).optional(),
  area: z.enum(LEARNING_AREAS).optional(),
  tier: z.enum(LEARNING_TIERS).optional(),
});

export type UpdateAgentLearning = z.infer<typeof updateAgentLearningSchema>;
