import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import * as dashboardController from "./dashboard.controller";

const router = Router();
router.use(requireAuth);

router.get("/stats", dashboardController.getDashboardStats);

export default router;

