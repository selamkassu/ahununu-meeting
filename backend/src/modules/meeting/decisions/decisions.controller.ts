import { Response } from "express";
import { z } from "zod";
import { AuthedRequest } from "../../../middleware/auth";
import { DECISION_STATUSES } from "../../../utils/enums";
import * as decisionsService from "./decisions.service";
import { handleError } from "../shared/meeting.types";

const decisionCreateSchema = z.object({
  title: z.string().min(3),
  description: z.string().optional(),
});

const decisionUpdateSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  status: z.enum(DECISION_STATUSES).optional(),
});

export async function getAllDecisionsOverview(req: AuthedRequest, res: Response) {
  try {
    const decisions = await decisionsService.getAllDecisionsOverview(req.query, req);
    res.json(decisions);
  } catch (err: any) {
    handleError(res, err, "Failed to fetch decisions.");
  }
}

export async function createDecision(req: AuthedRequest, res: Response) {
  const parsed = decisionCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Give the decision a title." });
  }

  try {
    const decision = await decisionsService.createDecision(req.params.id, parsed.data, req);
    res.status(201).json(decision);
  } catch (err: any) {
    handleError(res, err, "Failed to create decision.");
  }
}

export async function updateDecision(req: AuthedRequest, res: Response) {
  const parsed = decisionUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid decision update." });
  }

  try {
    const decision = await decisionsService.updateDecision(req.params.decisionId, parsed.data, req);
    res.json(decision);
  } catch (err: any) {
    handleError(res, err, "Decision not found.", 404);
  }
}

export async function updateDecisionWithMeeting(req: AuthedRequest, res: Response) {
  const parsed = decisionUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid decision update." });
  }

  try {
    const decision = await decisionsService.updateDecisionWithMeeting(
      req.params.id,
      req.params.decisionId,
      parsed.data,
      req
    );
    res.json(decision);
  } catch (err: any) {
    handleError(res, err, "Decision not found.", 404);
  }
}

export async function deleteDecision(req: AuthedRequest, res: Response) {
  try {
    await decisionsService.deleteDecision(req.params.decisionId, req);
    res.json({ ok: true });
  } catch (err: any) {
    handleError(res, err, "Decision not found.", 404);
  }
}

export async function deleteDecisionWithMeeting(req: AuthedRequest, res: Response) {
  try {
    await decisionsService.deleteDecisionWithMeeting(req.params.id, req.params.decisionId, req);
    res.json({ ok: true });
  } catch (err: any) {
    handleError(res, err, "Decision not found.", 404);
  }
}

