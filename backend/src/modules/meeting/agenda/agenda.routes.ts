import { Router } from "express";
import { requireAuth, requirePermission } from "../../../middleware/auth";
import * as agendaController from "./agenda.controller";

const router = Router();
router.use(requireAuth);

router.get("/agenda-overview/upcoming", agendaController.getUpcomingAgendaOverview);
router.post("/:id/agenda", requirePermission("agenda:create"), agendaController.createAgendaItem);
router.put("/agenda/:agendaId", requirePermission("agenda:edit"), agendaController.updateAgendaItem);
router.delete("/agenda/:agendaId", requirePermission("agenda:edit"), agendaController.deleteAgendaItem);

export default router;

