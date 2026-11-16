import { Router } from "express";
import { requireAuth, requirePermission } from "../../../middleware/auth";
import * as participantsController from "./participants.controller";

const router = Router();
router.use(requireAuth);

router.post(
  "/:id/participants",
  requirePermission("meetings:manage_participants", "meetings:edit:all", "meetings:edit:dept", "meetings:edit:own"),
  participantsController.addParticipants
);
router.delete(
  "/:id/participants/:participantId",
  requirePermission("meetings:manage_participants", "meetings:edit:all", "meetings:edit:dept", "meetings:edit:own"),
  participantsController.removeParticipant
);

// RSVP / Invitation
router.patch("/:id/invitation", participantsController.respondToInvitation);
router.patch("/:id/rsvp", participantsController.respondToInvitation);
router.patch("/:id/participants/:participantId/invitation", participantsController.updateParticipantInvitation);
router.patch("/:id/participants/:participantId/rsvp", participantsController.updateParticipantInvitation);

// Attendance
router.patch("/:id/participants/:participantId/attendance", participantsController.updateParticipantAttendance);
router.post("/:id/attendance/finalize", participantsController.finalizeAttendance);
router.post("/:id/attendance/reopen", participantsController.reopenAttendance);

export default router;

