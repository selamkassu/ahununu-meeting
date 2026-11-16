import { Request, Response } from "express";
import { z } from "zod";
import { PERMISSIONS } from "../../utils/enums";
import * as rolesService from "./roles.service";

const createSchema = z.object({
  name: z.string().min(2, "Role name must be at least 2 characters."),
  code: z
    .string()
    .min(2)
    .max(30)
    .regex(/^[A-Z][A-Z0-9_]*$/, "Code must be uppercase alphanumeric with underscores, e.g. DISPATCHER"),
  description: z.string().optional().nullable(),
  permissions: z.array(z.string()).min(1, "At least one permission is required."),
});

const updateSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional().nullable(),
  permissions: z.array(z.string()).min(1, "At least one permission is required.").optional(),
  isActive: z.boolean().optional(),
});

export async function getPermissions(_req: Request, res: Response) {
  try {
    const catalog = await rolesService.getPermissionsCatalog();
    res.json(catalog);
  } catch (err: any) {
    res.status(500).json({ error: "Failed to load permissions catalog." });
  }
}

export async function listRoles(req: Request, res: Response) {
  try {
    const includeUnassigned = req.query.includeUnassigned === "true";
    const roles = await rolesService.listRoles(includeUnassigned);
    res.json(roles);
  } catch (err: any) {
    res.status(500).json({ error: "Failed to list roles." });
  }
}

export async function getRole(req: Request, res: Response) {
  try {
    const role = await rolesService.getRoleById(req.params.id);
    res.json(role);
  } catch (err: any) {
    res.status(err.statusCode || 404).json({ error: err.message || "Role not found." });
  }
}

export async function createRole(req: Request, res: Response) {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Check the role name, code (uppercase), and select at least one permission.",
      details: parsed.error.format(),
    });
  }

  const { name, code, description, permissions } = parsed.data;
  const invalidPerms = permissions.filter((p) => !(PERMISSIONS as readonly string[]).includes(p));
  if (invalidPerms.length > 0) {
    return res.status(400).json({ error: `Invalid permissions: ${invalidPerms.join(", ")}` });
  }

  try {
    const role = await rolesService.createRole({ name, code, description, permissions });
    res.status(201).json(role);
  } catch (e: any) {
    if (e.code === "P2002") {
      return res.status(409).json({ error: "A role with that name or code already exists." });
    }
    res.status(500).json({ error: "Failed to create role." });
  }
}

export async function updateRole(req: Request, res: Response) {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid role update data.", details: parsed.error.format() });
  }

  const { permissions } = parsed.data;
  if (permissions) {
    const invalidPerms = permissions.filter((p) => !(PERMISSIONS as readonly string[]).includes(p));
    if (invalidPerms.length > 0) {
      return res.status(400).json({ error: `Invalid permissions: ${invalidPerms.join(", ")}` });
    }
  }

  try {
    const role = await rolesService.updateRole(req.params.id, parsed.data);
    res.json(role);
  } catch (e: any) {
    if (e.code === "P2002") {
      return res.status(409).json({ error: "A role with that name already exists." });
    }
    res.status(e.statusCode || 404).json({ error: e.message || "Role not found." });
  }
}

export async function deleteRole(req: Request, res: Response) {
  try {
    await rolesService.deleteRole(req.params.id);
    res.status(204).send();
  } catch (err: any) {
    res.status(err.statusCode || 404).json({ error: err.message || "Role not found." });
  }
}

