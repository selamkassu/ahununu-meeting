import { Router } from "express";
import { requireAuth, requirePermission } from "../../middleware/auth";
import * as rolesController from "./roles.controller";

const router = Router();
router.use(requireAuth);

router.get("/permissions", rolesController.getPermissions);
router.get("/", rolesController.listRoles);
router.get("/:id", rolesController.getRole);
router.post("/", requirePermission("roles:create"), rolesController.createRole);
router.put("/:id", requirePermission("roles:edit"), rolesController.updateRole);
router.delete("/:id", requirePermission("roles:delete"), rolesController.deleteRole);

export default router;

