import { Router } from "express";
import type { Db } from "@paperclipai/db";
import { createAgentLearningSchema, updateAgentLearningSchema } from "@paperclipai/shared";
import { validate } from "../middleware/validate.js";
import { agentLearningService, agentService, logActivity } from "../services/index.js";
import { assertCompanyAccess, getActorInfo } from "./authz.js";

export function agentLearningRoutes(db: Db) {
  const router = Router();
  const svc = agentLearningService(db);
  const agentsSvc = agentService(db);

  router.get("/agents/:agentId/learnings", async (req, res) => {
    const agentId = req.params.agentId as string;
    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);
    const result = await svc.list(agentId, {
      status: req.query.status as string | undefined,
      type: req.query.type as string | undefined,
      area: req.query.area as string | undefined,
    });
    res.json(result);
  });

  router.get("/agent-learnings/:id", async (req, res) => {
    const id = req.params.id as string;
    const learning = await svc.getById(id);
    if (!learning) {
      res.status(404).json({ error: "Learning not found" });
      return;
    }
    assertCompanyAccess(req, learning.companyId);
    res.json(learning);
  });

  router.post(
    "/agents/:agentId/learnings",
    validate(createAgentLearningSchema),
    async (req, res) => {
      const agentId = req.params.agentId as string;
      const agent = await agentsSvc.getById(agentId);
      if (!agent) {
        res.status(404).json({ error: "Agent not found" });
        return;
      }
      assertCompanyAccess(req, agent.companyId);
      const learning = await svc.create(agentId, agent.companyId, req.body);
      const actor = getActorInfo(req);
      await logActivity(db, {
        companyId: agent.companyId,
        actorType: actor.actorType,
        actorId: actor.actorId,
        agentId: actor.agentId,
        action: "agent_learning.created",
        entityType: "agent_learning",
        entityId: learning.id,
        details: { type: learning.type, area: learning.area },
      });
      res.status(201).json(learning);
    },
  );

  router.patch(
    "/agent-learnings/:id",
    validate(updateAgentLearningSchema),
    async (req, res) => {
      const id = req.params.id as string;
      const existing = await svc.getById(id);
      if (!existing) {
        res.status(404).json({ error: "Learning not found" });
        return;
      }
      assertCompanyAccess(req, existing.companyId);
      const learning = await svc.update(id, req.body);
      if (!learning) {
        res.status(404).json({ error: "Learning not found" });
        return;
      }
      res.json(learning);
    },
  );

  router.delete("/agent-learnings/:id", async (req, res) => {
    const id = req.params.id as string;
    const existing = await svc.getById(id);
    if (!existing) {
      res.status(404).json({ error: "Learning not found" });
      return;
    }
    assertCompanyAccess(req, existing.companyId);
    const learning = await svc.remove(id);
    if (!learning) {
      res.status(404).json({ error: "Learning not found" });
      return;
    }
    res.json(learning);
  });

  return router;
}
