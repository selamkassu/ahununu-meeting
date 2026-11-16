import { Request, Response } from "express";
import { z } from "zod";
import { AuthedRequest } from "../../middleware/auth";
import { USER_STATUSES } from "../../utils/enums";
import * as usersService from "./users.service";

const approveSchema = z.object({
  roleId: z.string().min(1, "Please select an assigned role."),
  departmentId: z.string().optional().nullable(),
  jobTitle: z.string().optional().nullable(),
});

const rejectSchema = z.object({
  reason: z.string().optional(),
});

const createSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional().nullable(),
  password: z.string().min(6),
  roleId: z.string().min(1, "Role is required."),
  departmentId: z.string().min(1),
  jobTitle: z.string().optional().nullable(),
  status: z.enum(USER_STATUSES).optional().default("ACTIVE"),
  responsibilities: z.string().optional().nullable(),
});

const updateSchema = z.object({
  name: z.string().min(2).optional(),
  email: z.string().email().optional(),
  phone: z.string().optional().nullable(),
  password: z.string().min(6).optional(),
  roleId: z.string().optional(),
  departmentId: z.string().optional().nullable(),
  jobTitle: z.string().optional().nullable(),
  status: z.enum(USER_STATUSES).optional(),
  isActive: z.boolean().optional(),
  responsibilities: z.string().optional().nullable(),
});

const statusSchema = z.object({
  status: z.enum(USER_STATUSES),
});

export async function getPendingApprovalsCount(_req: Request, res: Response) {
  try {
    const count = await usersService.getPendingApprovalsCount();
    res.json({ count });
  } catch {
    res.status(500).json({ error: "Failed to fetch pending approvals count." });
  }
}

export async function getPendingApprovals(_req: Request, res: Response) {
  try {
    const users = await usersService.getPendingApprovals();
    res.json(users);
  } catch {
    res.status(500).json({ error: "Failed to fetch pending user approvals." });
  }
}

export async function approveUser(req: AuthedRequest, res: Response) {
  const parsed = approveSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Please select an operational role from the dropdown menu.",
      details: parsed.error.format(),
    });
  }

  try {
    const result = await usersService.approveUser(req.params.id, parsed.data, {
      userId: req.user?.userId || "",
      roleCode: req.user?.roleCode,
      email: (req as any).user?.email,
    });
    res.json(result);
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || "Failed to approve user account and assign role." });
  }
}

export async function rejectUser(req: AuthedRequest, res: Response) {
  const parsed = rejectSchema.safeParse(req.body || {});
  const reason = parsed.success ? parsed.data.reason : undefined;

  try {
    const result = await usersService.rejectUser(req.params.id, reason, req.user?.userId);
    res.json(result);
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || "Failed to decline user registration." });
  }
}

export async function listUsers(req: Request, res: Response) {
  try {
    const users = await usersService.listUsers(req.query);
    res.json(users);
  } catch {
    res.status(500).json({ error: "Failed to list users." });
  }
}

export async function getUser(req: Request, res: Response) {
  try {
    const user = await usersService.getUserById(req.params.id);
    res.json(user);
  } catch (err: any) {
    res.status(err.statusCode || 404).json({ error: err.message || "User not found." });
  }
}

export async function createUser(req: Request, res: Response) {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Check the full name, email, password (6+ chars), role, and department.",
      details: parsed.error.format(),
    });
  }

  try {
    const user = await usersService.createUser(parsed.data);
    res.status(201).json(user);
  } catch (e: any) {
    res.status(e.statusCode || 409).json({ error: e.message || "A user with that email already exists." });
  }
}

export async function updateUser(req: Request, res: Response) {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid user update data.", details: parsed.error.format() });
  }

  try {
    const user = await usersService.updateUser(req.params.id, parsed.data);
    res.json(user);
  } catch (e: any) {
    res.status(e.statusCode || 404).json({ error: e.message || "User not found." });
  }
}

export async function updateUserStatus(req: Request, res: Response) {
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid status. Must be ACTIVE, SUSPENDED, or DEACTIVATED." });
  }

  try {
    const user = await usersService.updateUserStatus(req.params.id, parsed.data.status);
    res.json(user);
  } catch {
    res.status(404).json({ error: "User not found." });
  }
}

export async function deleteUser(req: AuthedRequest, res: Response) {
  try {
    await usersService.deleteUser(req.params.id, req.user?.userId);
    res.status(204).send();
  } catch (err: any) {
    if (err.isHistoricalRecord) {
      return res.status(409).json({ error: err.message, isHistoricalRecord: true });
    }
    res.status(err.statusCode || 500).json({ error: err.message || "Failed to delete user account." });
  }
}

