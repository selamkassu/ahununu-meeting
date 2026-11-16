import { Response } from "express";
import { z } from "zod";
import { AuthedRequest } from "../../../middleware/auth";
import { AGENDA_STATUSES } from "../../../utils/enums";
import * as agendaService from "./agenda.service";
import { handleError } from "../shared/meeting.types";

const agendaCreateSchema = z.object({
  title: z.string().min(2),
  description: z.string().nullable().optional(),
  presenter: z.string().nullable().optional(),
  durationMin: z.number().optional(),
});

const agendaUpdateSchema = z.object({
  title: z.string().min(2).optional(),
  description: z.string().nullable().optional(),
  presenter: z.string().nullable().optional(),
  durationMin: z.number().optional(),
  status: z.enum(AGENDA_STATUSES).optional(),
  order: z.number().optional(),
});

export async function getUpcomingAgendaOverview(req: AuthedRequest, res: Response) {
  try {
    const items = await agendaService.getUpcomingAgendaOverview(req);
    res.json(items);
  } catch (err: any) {
    handleError(res, err, "Failed to fetch upcoming agenda items.");
  }
}

export async function createAgendaItem(req: AuthedRequest, res: Response) {
  const parsed = agendaCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Give the agenda item a title." });
  }

  try {
    const item = await agendaService.createAgendaItem(req.params.id, parsed.data, req);
    res.status(201).json(item);
  } catch (err: any) {
    handleError(res, err, "Failed to create agenda item.");
  }
}

export async function updateAgendaItem(req: AuthedRequest, res: Response) {
  const parsed = agendaUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid agenda update." });
  }

  try {
    const item = await agendaService.updateAgendaItem(req.params.agendaId, parsed.data, req);
    res.json(item);
  } catch (err: any) {
    handleError(res, err, "Agenda item not found.", 404);
  }
}

export async function deleteAgendaItem(req: AuthedRequest, res: Response) {
  try {
    await agendaService.deleteAgendaItem(req.params.agendaId, req);
    res.status(204).send();
  } catch (err: any) {
    handleError(res, err, "Agenda item not found.", 404);
  }
}

