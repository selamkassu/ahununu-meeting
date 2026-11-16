import { Router } from "express";
import agendaRoutes from "./agenda/agenda.routes";
import minutesRoutes from "./minutes/minutes.routes";
import decisionsRoutes from "./decisions/decisions.routes";
import documentsRoutes from "./documents/documents.routes";
import participantsRoutes from "./participants/participants.routes";
import workflowRoutes from "./workflow/workflow.routes";
import coreRoutes from "./core/core.routes";

const router = Router();

// 1. Static and cross-meeting sub-routers first to ensure exact paths are matched before parameterized `/:id`
router.use("/", agendaRoutes);
router.use("/", minutesRoutes);
router.use("/", decisionsRoutes);
router.use("/", documentsRoutes);

// 2. Specialized meeting lifecycle sub-routers
router.use("/", participantsRoutes);
router.use("/", workflowRoutes);

// 3. Core meeting CRUD router (contains `/:id` catch-all)
router.use("/", coreRoutes);

export default router;
