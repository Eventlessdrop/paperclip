import { Router } from "express";
import type { Db } from "@paperclipai/db";
import { morningReviewService } from "../services/morning-review.js";
import { assertCompanyAccess } from "./authz.js";

export function morningReviewRoutes(db: Db) {
  const router = Router();
  const svc = morningReviewService(db);

  router.get("/companies/:companyId/morning-review", async (req, res) => {
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const hours = Math.min(Number(req.query.hours) || 24, 168); // max 7 days
    const summary = await svc.summary(companyId, hours);
    res.json(summary);
  });

  return router;
}
