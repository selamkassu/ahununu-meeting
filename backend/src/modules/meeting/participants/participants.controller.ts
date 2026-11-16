import { Response } from "express";
import { z } from "zod";
import { AuthedRequest } from "../../../middleware/auth";
import * as participantsService from "./participants.service";
import { handleError } from "../shared/meeting.types";

const invitationSchema = z.object({
  status: z.enum(["ACCEPTED", "REJECTED", "DECLINED", "INVITED"]),
  rejectionReason: z.string().optional().nullable(),
});

const attendanceFinalizeSchema = z.object({
  records: z
    .array(
      z.object({
        participantId: z.string(),
        status: z.enum(["ATTENDED", "NOT ATTENDED"]),
      }),
    )
    .optional(),
});

export async function addParticipants(req: AuthedRequest, res: Response) {
  const schema = z.object({ userIds: z.array(z.string()).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Provide at least one participant." });
  }

  try {
    const updated = await participantsService.addParticipants(req.params.id, parsed.data.userIds, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to add participants.");
  }
}

export async function removeParticipant(req: AuthedRequest, res: Response) {
  try {
    const updated = await participantsService.removeParticipant(req.params.id, req.params.participantId, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to remove participant.");
  }
}

export async function respondToInvitation(req: AuthedRequest, res: Response) {
  const parsed = invitationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid invitation status or payload." });
  }

  try {
    const updated = await participantsService.respondToInvitation(req.params.id, parsed.data, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to update invitation response.");
  }
}

export async function updateParticipantInvitation(req: AuthedRequest, res: Response) {
  const parsed = invitationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid invitation status or payload." });
  }

  try {
    const updated = await participantsService.updateParticipantInvitation(
      req.params.id,
      req.params.participantId,
      parsed.data,
      req
    );
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to update participant invitation.");
  }
}

export async function updateParticipantAttendance(req: AuthedRequest, res: Response) {
  const schema = z.object({ participated: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid attendance parameter." });
  }

  try {
    const updated = await participantsService.updateParticipantAttendance(
      req.params.id,
      req.params.participantId,
      parsed.data.participated,
      req
    );
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to update attendance.");
  }
}

export async function finalizeAttendance(req: AuthedRequest, res: Response) {
  const parsed = attendanceFinalizeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid attendance payload format." });
  }

  try {
    const updated = await participantsService.finalizeAttendance(req.params.id, parsed.data.records, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to finalize attendance.");
  }
}

export async function reopenAttendance(req: AuthedRequest, res: Response) {
  try {
    const updated = await participantsService.reopenAttendance(req.params.id, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to reopen attendance.");
  }
}

