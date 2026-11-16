import { Router } from "express";
import { requireAuth, requirePermission } from "../../middleware/auth";
import * as usersController from "./users.controller";

const router = Router();
router.use(requireAuth);

router.get("/approvals/count", requirePermission("users:approve"), usersController.getPendingApprovalsCount);
router.get("/approvals", requirePermission("users:approve"), usersController.getPendingApprovals);
router.post("/:id/approve", requirePermission("users:approve"), usersController.approveUser);
router.post("/:id/reject", requirePermission("users:approve"), usersController.rejectUser);

router.get("/", usersController.listUsers);
router.get("/:id", usersController.getUser);
router.post("/", requirePermission("users:create"), usersController.createUser);
router.put("/:id", requirePermission("users:edit"), usersController.updateUser);
router.patch("/:id/status", requirePermission("users:manage_status"), usersController.updateUserStatus);
router.delete("/:id", requirePermission("users:delete"), usersController.deleteUser);

export default router;

