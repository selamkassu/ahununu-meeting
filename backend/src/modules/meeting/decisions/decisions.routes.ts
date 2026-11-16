import { Router } from "express";
import { requireAuth, requirePermission } from "../../../middleware/auth";
import * as decisionsController from "./decisions.controller";

const router = Router();
router.use(requireAuth);

router.get("/decisions-overview/all", decisionsController.getAllDecisionsOverview);
router.post("/:id/decisions", requirePermission("decisions:create"), decisionsController.createDecision);
router.put(
  "/decisions/:decisionId",
  requirePermission("decisions:edit:all", "decisions:edit:dept", "decisions:edit:own"),
  decisionsController.updateDecision
);
router.put(
  "/:id/decisions/:decisionId",
  requirePermission("decisions:edit:all", "decisions:edit:dept", "decisions:edit:own"),
  decisionsController.updateDecisionWithMeeting
);
router.delete(
  "/decisions/:decisionId",
  requirePermission("decisions:delete:all", "decisions:delete:dept", "decisions:delete:own"),
  decisionsController.deleteDecision
);
router.delete(
  "/:id/decisions/:decisionId",
  requirePermission("decisions:delete:all", "decisions:delete:dept", "decisions:delete:own"),
  decisionsController.deleteDecisionWithMeeting
);

export default router;

