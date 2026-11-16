import { Response } from "express";
import { AuthedRequest } from "../../../middleware/auth";
import * as workflowService from "./workflow.service";
import { handleError } from "../shared/meeting.types";

export async function requestSignatures(req: AuthedRequest, res: Response) {
  try {
    const updated = await workflowService.requestSignatures(req.params.id, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to initiate signature requests.");
  }
}

export async function participantSign(req: AuthedRequest, res: Response) {
  try {
    const { signature } = req.body || {};
    const userAgent = (req.headers["user-agent"] as string) || null;
    const updated = await workflowService.submitParticipantSignature(
      req.params.id,
      signature,
      userAgent,
      req
    );
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to submit participant signature.");
  }
}

export async function getSignatures(req: AuthedRequest, res: Response) {
  try {
    const signatures = await workflowService.getSignatures(req.params.id);
    res.json(signatures);
  } catch (err: any) {
    handleError(res, err, "Failed to load signatures.");
  }
}

export async function approveMeeting(req: AuthedRequest, res: Response) {
  try {
    const userAgent = (req.headers["user-agent"] as string) || null;
    const updated = await workflowService.approveMeeting(req.params.id, req.body, userAgent, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to approve meeting. Please try again.");
  }
}

export async function unlockMeeting(req: AuthedRequest, res: Response) {
  try {
    const updated = await workflowService.unlockMeeting(req.params.id, req.body, req);
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, "Failed to unlock meeting.");
  }
}

