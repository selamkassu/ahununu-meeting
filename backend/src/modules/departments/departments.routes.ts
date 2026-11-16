import { Router } from "express";
import { requireAuth, requirePermission } from "../../middleware/auth";
import * as departmentsController from "./departments.controller";

const router = Router();
router.use(requireAuth);

router.get("/", departmentsController.listDepartments);
router.get("/:id", departmentsController.getDepartment);
router.post("/", requirePermission("departments:create"), departmentsController.createDepartment);
router.put("/:id", requirePermission("departments:edit"), departmentsController.updateDepartment);
router.patch("/:id/toggle-active", requirePermission("departments:edit"), departmentsController.toggleDepartmentActive);
router.delete("/:id", requirePermission("departments:delete"), departmentsController.deleteDepartment);

export default router;

