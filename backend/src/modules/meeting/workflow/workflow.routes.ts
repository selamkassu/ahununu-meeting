import { Router } from "express";
import { requireAuth } from "../../../middleware/auth";
import * as workflowController from "./workflow.controller";

const router = Router();
router.use(requireAuth);

router.post("/:id/request-signatures", workflowController.requestSignatures);
router.post("/:id/participant-sign", workflowController.participantSign);
router.get("/:id/signatures", workflowController.getSignatures);
router.post("/:id/approve", workflowController.approveMeeting);
router.post("/:id/unlock", workflowController.unlockMeeting);

export default router;

