import { Router } from "express";
import { requireAuth, requirePermission } from "../../../middleware/auth";
import * as coreController from "./core.controller";

const router = Router();
router.use(requireAuth);

router.get("/", coreController.listMeetings);

router.post("/", requirePermission("meetings:create"), coreController.createMeeting);
router.get("/:id", coreController.getMeeting);
router.put(
  "/:id",
  requirePermission("meetings:edit:all", "meetings:edit:dept", "meetings:edit:own"),
  coreController.updateMeeting
);
router.delete(
  "/:id",
  requirePermission("meetings:delete:all", "meetings:delete:dept", "meetings:delete:own"),
  coreController.deleteMeeting
);
router.post(
  "/:id/complete",
  requirePermission("meetings:edit:all", "meetings:edit:dept", "meetings:edit:own"),
  coreController.completeMeeting
);

export default router;

