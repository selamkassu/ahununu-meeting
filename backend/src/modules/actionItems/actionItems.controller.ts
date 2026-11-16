import { Response } from "express";
import { z } from "zod";
import { AuthedRequest } from "../../middleware/auth";
import { ACTION_ITEM_STATUSES, PRIORITIES } from "../../utils/enums";
import * as actionItemsService from "./actionItems.service";

export const createActionItemSchema = z.object({
  meetingId: z.string().min(1),
  decisionId: z.string().optional(),
  title: z.string().min(2),
  description: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  assignedToId: z.string().optional(),
  assigneeIds: z.array(z.string()).optional(),
  departmentId: z.string().optional(),
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  deadline: z.string(),
  assignmentMode: z.enum(["SHARED", "INDIVIDUAL"]).default("SHARED").optional(),
});

export const batchItemSchema = z.object({
  title: z.string().min(2),
  description: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  assigneeIds: z.array(z.string()).min(1),
  deadline: z.string(),
  priority: z.enum(PRIORITIES).default("MEDIUM").optional(),
  decisionId: z.string().optional(),
  assignmentMode: z.enum(["SHARED", "INDIVIDUAL"]).default("SHARED").optional(),
});

export const batchCreateActionItemsSchema = z.object({
  meetingId: z.string().min(1),
  items: z.array(batchItemSchema).min(1),
});

export const updateActionItemSchema = z.object({
  status: z.enum(ACTION_ITEM_STATUSES).optional(),
  progressPercent: z.number().min(0).max(100).optional(),
  priority: z.enum(PRIORITIES).optional(),
  deadline: z.string().optional(),
  title: z.string().min(3).optional(),
  description: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  assignedToId: z.string().optional(),
  assigneeIds: z.array(z.string()).optional(),
});

export async function listActionItems(req: AuthedRequest, res: Response) {
  try {
    const items = await actionItemsService.listActionItems(req.query, req);
    res.json(items);
  } catch (err: any) {
    const status = err.statusCode || 500;
    res.status(status).json({ error: err.message || "Failed to list action items." });
  }
}

export async function createActionItem(req: AuthedRequest, res: Response) {
  try {
    const parsed = createActionItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Check title, assignees, department and deadline.",
        details: parsed.error.flatten(),
      });
    }

    const created = await actionItemsService.createActionItem(parsed.data, req);
    return res.status(201).json(created);
  } catch (err: any) {
    console.error("Action item creation error:", err);
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err?.message || "Failed to create action item." });
  }
}

export async function batchCreateActionItems(req: AuthedRequest, res: Response) {
  try {
    const parsed = batchCreateActionItemsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid batch action items payload.",
        details: parsed.error.flatten(),
      });
    }

    const result = await actionItemsService.batchCreateActionItems(parsed.data, req);
    return res.status(201).json(result);
  } catch (err: any) {
    console.error("Batch action item creation error:", err);
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err?.message || "Failed to create batch action items." });
  }
}

export async function getActionItem(req: AuthedRequest, res: Response) {
  try {
    const item = await actionItemsService.getActionItemById(req.params.id, req);
    res.json(item);
  } catch (err: any) {
    const status = err.statusCode || 500;
    res.status(status).json({ error: err.message || "Action item not found." });
  }
}

export async function updateActionItem(req: AuthedRequest, res: Response) {
  try {
    const parsed = updateActionItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid action item update." });
    }

    const updated = await actionItemsService.updateActionItem(req.params.id, parsed.data, req);
    res.json(updated);
  } catch (err: any) {
    console.error("Action item update error:", err);
    const status = err.statusCode || 500;
    res.status(status).json({ error: err.message || "Failed to update action item." });
  }
}

export async function deleteActionItem(req: AuthedRequest, res: Response) {
  try {
    await actionItemsService.deleteActionItem(req.params.id, req);
    res.status(204).send();
  } catch (err: any) {
    const status = err.statusCode || 500;
    res.status(status).json({ error: err.message || "Action item not found." });
  }
}

