import { Request, Response } from "express";
import { z } from "zod";
import * as departmentsService from "./departments.service";

const upsertSchema = z.object({
  name: z.string().min(2, "Department name must be at least 2 characters"),
  code: z.string().min(2).max(10),
  description: z.string().optional().nullable(),
  headId: z.string().optional().nullable(),
});

const updateSchema = z.object({
  name: z.string().min(2, "Department name must be at least 2 characters").optional(),
  code: z.string().min(2).max(10).optional(),
  description: z.string().optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  isActive: z.boolean().optional(),
  headId: z.string().optional().nullable(),
});

export async function listDepartments(_req: Request, res: Response) {
  try {
    const departments = await departmentsService.listDepartments();
    res.json(departments);
  } catch (err: any) {
    res.status(500).json({ error: "Failed to list departments." });
  }
}

export async function getDepartment(req: Request, res: Response) {
  try {
    const dept = await departmentsService.getDepartmentById(req.params.id);
    res.json(dept);
  } catch (err: any) {
    res.status(err.statusCode || 404).json({ error: err.message || "Department not found." });
  }
}

export async function createDepartment(req: Request, res: Response) {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Provide a department name and short code." });
  }
  try {
    const dept = await departmentsService.createDepartment({
      ...parsed.data,
      status: req.body.status,
    });
    res.status(201).json(dept);
  } catch (err: any) {
    res.status(409).json({ error: "A department with that name or code already exists." });
  }
}

export async function updateDepartment(req: Request, res: Response) {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues?.[0]?.message || "Invalid department data.";
    return res.status(400).json({ error: errorMsg });
  }

  try {
    const dept = await departmentsService.updateDepartment(
      req.params.id,
      parsed.data,
      "headId" in req.body
    );
    res.json(dept);
  } catch (err: any) {
    if (err.code === "P2002") {
      return res.status(409).json({ error: "A department with that name or code already exists." });
    }
    res.status(404).json({ error: "Department not found." });
  }
}

export async function toggleDepartmentActive(req: Request, res: Response) {
  try {
    const updated = await departmentsService.toggleDepartmentActive(req.params.id);
    res.json(updated);
  } catch (err: any) {
    res.status(err.statusCode || 404).json({ error: err.message || "Department not found." });
  }
}

export async function deleteDepartment(req: Request, res: Response) {
  try {
    await departmentsService.deleteDepartment(req.params.id);
    res.status(204).send();
  } catch {
    res.status(409).json({ error: "This department is in use and cannot be deleted. Deactivate it instead." });
  }
}

