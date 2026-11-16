import { Router } from "express";
import { requireAuth, requirePermission } from "../../middleware/auth";
import * as actionItemsController from "./actionItems.controller";

const router = Router();

router.use(requireAuth);

router.get("/", actionItemsController.listActionItems);
router.post("/", requirePermission("action_items:create"), actionItemsController.createActionItem);
router.post("/batch", requirePermission("action_items:create"), actionItemsController.batchCreateActionItems);
router.get("/:id", actionItemsController.getActionItem);
router.put("/:id", actionItemsController.updateActionItem);
router.delete(
  "/:id",
  requirePermission(
    "action_items:delete:all",
    "action_items:delete:dept",
    "action_items:delete:own",
    "meetings:edit:all",
    "meetings:edit:dept",
    "meetings:edit:own"
  ),
  actionItemsController.deleteActionItem
);

export default router;

