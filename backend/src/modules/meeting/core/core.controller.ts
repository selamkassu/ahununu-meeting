import { Response } from "express";
import { z } from "zod";
import { AuthedRequest } from "../../../middleware/auth";
import { PRIORITIES, MEETING_STATUSES } from "../../../utils/enums";
import * as coreService from "./core.service";
import { handleError } from "../shared/meeting.types";

const createSchema = z.object({
  title: z.string().min(3),
  description: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  location: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  onlineLink: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  departmentId: z.string().min(1),
  participantIds: z.array(z.string()).min(1, "Please select at least one participant to schedule the meeting."),
  agendaItems: z
    .array(
      z.object({
        title: z.string().min(2),
        description: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
        presenter: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
        durationMin: z.number().optional(),
      }),
    )
    .default([]),
});

const updateSchema = z.object({
  title: z.string().min(3).optional(),
  description: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  date: z.string().optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  location: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  onlineLink: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(MEETING_STATUSES).optional(),
  postponementReason: z.preprocess((val) => (val === "" ? null : val), z.string().nullable().optional()),
  departmentId: z.string().optional(),
  participantIds: z.array(z.string()).min(1, "Please select at least one participant.").optional(),
});

export async function listMeetings(req: AuthedRequest, res: Response) {
  try {
    const meetings = await coreService.listMeetings(req.query, req);
    res.json(meetings);
  } catch (err: any) {
    handleError(res, err, "Failed to load meetings.");
  }
}

export async function createMeeting(req: AuthedRequest, res: Response) {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    const issues = parsed.error.issues;
    const participantIssue = issues.find((i) => i.path.includes("participantIds"));
    return res.status(400).json({
      error: participantIssue?.message || "Check the meeting title, date, time, department, and participants.",
      details: parsed.error.flatten(),
    });
  }

  try {
    const meeting = await coreService.createMeeting(parsed.data, req);
    res.status(201).json(meeting);
  } catch (err: any) {
    handleError(res, err, "Failed to create meeting.", 400);
  }
}

export async function getMeeting(req: AuthedRequest, res: Response) {
  try {
    const meeting = await coreService.getMeetingById(req.params.id, req);
    res.json(meeting);
  } catch (err: any) {
    handleError(res, err, "Meeting not found.", 404);
  }
}

export async function updateMeeting(req: AuthedRequest, res: Response) {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    const issues = Object.entries(fieldErrors)
      .map(([k, v]) => `${k}: ${v?.join(", ")}`)
      .join("; ");
    return res.status(400).json({
      error: issues ? `Invalid meeting update: ${issues}` : "Invalid meeting update.",
      details: parsed.error.flatten(),
    });
  }

  try {
    const meeting = await coreService.updateMeeting(req.params.id, parsed.data, req);
    res.json(meeting);
  } catch (err: any) {
    handleError(res, err, "Meeting not found.", 404);
  }
}

export async function deleteMeeting(req: AuthedRequest, res: Response) {
  try {
    await coreService.deleteMeeting(req.params.id, req);
    res.status(204).send();
  } catch (err: any) {
    handleError(res, err, "Meeting not found.", 404);
  }
}

export async function completeMeeting(req: AuthedRequest, res: Response) {
  try {
    const updated = await coreService.completeMeeting(req.params.id, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to complete meeting.");
  }
}

