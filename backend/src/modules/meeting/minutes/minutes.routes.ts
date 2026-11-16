import { Router } from "express";
import { requireAuth, requirePermission } from "../../../middleware/auth";
import * as minutesController from "./minutes.controller";

const router = Router();
router.use(requireAuth);

router.get("/minutes-overview/recent", minutesController.getRecentMinutesOverview);
router.post("/:id/minutes", requirePermission("minutes:create"), minutesController.createMinute);
router.put(
  "/:id/minutes/summary",
  requirePermission("minutes:create", "minutes:edit:all", "minutes:edit:dept", "minutes:edit:own"),
  minutesController.upsertMinutesSummary
);
router.put(
  "/:id/minutes/attendee/:userId",
  requirePermission("minutes:create", "minutes:edit:all", "minutes:edit:dept", "minutes:edit:own"),
  minutesController.upsertAttendeeMinutes
);
router.delete(
  "/:id/minutes/attendee/:userId",
  requirePermission("minutes:edit:all", "minutes:edit:dept", "minutes:edit:own"),
  minutesController.clearAttendeeMinutes
);
router.put(
  "/:id/minutes/:minuteId",
  requirePermission("minutes:edit:all", "minutes:edit:dept", "minutes:edit:own"),
  minutesController.updateMinute
);
router.put(
  "/minutes/:minuteId",
  requirePermission("minutes:edit:all", "minutes:edit:dept", "minutes:edit:own"),
  minutesController.updateMinuteGlobal
);
router.delete(
  "/:id/minutes/:minuteId",
  requirePermission("minutes:edit:all", "minutes:edit:dept", "minutes:edit:own"),
  minutesController.deleteMinute
);

export default router;

