import { Response } from "express";
import { AuthedRequest } from "../../../middleware/auth";
import * as documentsService from "./documents.service";
import { handleError } from "../shared/meeting.types";

export async function getAllDocumentsOverview(req: AuthedRequest, res: Response) {
  try {
    const documents = await documentsService.getAllDocumentsOverview(req);
    res.json(documents);
  } catch (err: any) {
    handleError(res, err, "Failed to fetch documents.");
  }
}

export async function uploadDocument(req: AuthedRequest, res: Response) {
  if (!req.file) {
    return res.status(400).json({ error: "No file selected." });
  }

  try {
    const doc = await documentsService.uploadDocument(req.params.id, req.file, req);
    res.status(201).json(doc);
  } catch (err: any) {
    handleError(res, err, "Failed to upload document.");
  }
}

export async function downloadDocument(req: AuthedRequest, res: Response) {
  try {
    const { filePath, fileName } = await documentsService.getDocumentDownloadInfo(
      req.params.id,
      req.params.documentId,
      req
    );
    res.download(filePath, fileName);
  } catch (err: any) {
    handleError(res, err, "Failed to download document.");
  }
}

export async function viewDocument(req: AuthedRequest, res: Response) {
  try {
    const { filePath, fileName, fileType } = await documentsService.getDocumentViewInfo(
      req.params.id,
      req.params.documentId,
      req
    );
    res.setHeader("Content-Type", fileType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(fileName)}"`);
    res.sendFile(filePath);
  } catch (err: any) {
    handleError(res, err, "Failed to view document.");
  }
}

export async function deleteDocument(req: AuthedRequest, res: Response) {
  try {
    await documentsService.deleteDocument(req.params.id, req.params.documentId, req);
    res.status(204).send();
  } catch (err: any) {
    handleError(res, err, "Failed to delete document.");
  }
}

export async function deleteDocumentGlobal(req: AuthedRequest, res: Response) {
  try {
    await documentsService.deleteDocumentGlobal(req.params.documentId, req);
    res.status(204).send();
  } catch (err: any) {
    handleError(res, err, "Failed to delete document.");
  }
}

