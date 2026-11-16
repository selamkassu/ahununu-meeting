import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import * as authController from "./auth.controller";

const router = Router();

router.get("/google/config", authController.getGoogleConfig);
router.get("/departments", authController.getDepartments);
router.post("/google", authController.googleAuth);
router.post("/register", authController.register);
router.post("/login", authController.login);
router.get("/me", requireAuth, authController.getCurrentUser);
router.put("/profile", requireAuth, authController.updateProfile);
router.put("/change-password", requireAuth, authController.changePassword);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);

export default router;

