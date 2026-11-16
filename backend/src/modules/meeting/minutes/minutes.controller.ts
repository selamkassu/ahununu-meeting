import { Response } from "express";
import { z } from "zod";
import { AuthedRequest } from "../../../middleware/auth";
import * as minutesService from "./minutes.service";
import { handleError } from "../shared/meeting.types";

const minuteContentSchema = z.object({ content: z.string().min(3) });
const minuteSummarySchema = z.object({ content: z.string() });
const minuteAttendeeSchema = z.object({
  content: z.string(),
  attendeeName: z.string().optional(),
});

export async function getRecentMinutesOverview(req: AuthedRequest, res: Response) {
  try {
    const items = await minutesService.getRecentMinutesOverview(req);
    res.json(items);
  } catch (err: any) {
    handleError(res, err, "Failed to fetch recent minutes.");
  }
}

export async function createMinute(req: AuthedRequest, res: Response) {
  const parsed = minuteContentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Minutes cannot be empty." });
  }

  try {
    const minutes = await minutesService.createMinute(req.params.id, parsed.data.content, req);
    res.status(201).json(minutes);
  } catch (err: any) {
    handleError(res, err, "Failed to create minutes.");
  }
}

export async function upsertMinutesSummary(req: AuthedRequest, res: Response) {
  const parsed = minuteSummarySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid content." });
  }

  try {
    const { minute, isCreated } = await minutesService.upsertMinutesSummary(req.params.id, parsed.data.content, req);
    if (isCreated) {
      return res.status(201).json(minute);
    }
    return res.json(minute);
  } catch (err: any) {
    handleError(res, err, "Failed to update minutes summary.");
  }
}

export async function upsertAttendeeMinutes(req: AuthedRequest, res: Response) {
  const parsed = minuteAttendeeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid content." });
  }

  try {
    const { minute, isCreated } = await minutesService.upsertAttendeeMinutes(
      req.params.id,
      req.params.userId,
      parsed.data.content,
      parsed.data.attendeeName,
      req
    );
    if (isCreated) {
      return res.status(201).json(minute);
    }
    return res.json(minute);
  } catch (err: any) {
    handleError(res, err, "Failed to update attendee minutes.");
  }
}

export async function clearAttendeeMinutes(req: AuthedRequest, res: Response) {
  try {
    await minutesService.clearAttendeeMinutes(req.params.id, req.params.userId, req);
    res.json({ ok: true });
  } catch (err: any) {
    handleError(res, err, "Failed to clear attendee minutes.");
  }
}

export async function updateMinute(req: AuthedRequest, res: Response) {
  const parsed = minuteContentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Minutes cannot be empty." });
  }

  try {
    const updated = await minutesService.updateMinute(req.params.minuteId, req.params.id, parsed.data.content, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Minutes not found.", 404);
  }
}

export async function updateMinuteGlobal(req: AuthedRequest, res: Response) {
  const parsed = minuteContentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Minutes cannot be empty." });
  }

  try {
    const updated = await minutesService.updateMinuteGlobal(req.params.minuteId, parsed.data.content, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Minutes not found.", 404);
  }
}

export async function deleteMinute(req: AuthedRequest, res: Response) {
  try {
    await minutesService.deleteMinute(req.params.minuteId, req.params.id, req);
    res.json({ ok: true });
  } catch (err: any) {
    handleError(res, err, "Minutes not found.", 404);
  }
}

