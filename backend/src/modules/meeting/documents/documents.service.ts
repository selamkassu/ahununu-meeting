import fs from "fs";
import { prisma } from "../../../lib/prisma";
import { AuthedRequest } from "../../../middleware/auth";
import { checkOwnershipAccess, ensureUserPermissions } from "../../../utils/ownership";
import { HttpError } from "../shared/meeting.types";
import { checkMeetingLock, resolveFilePath } from "../shared/meeting.guards";

/**
 * Cross-meeting all documents overview
 */
export async function getAllDocumentsOverview(req: AuthedRequest) {
  const where: any = {};
  if (req.user) {
    await ensureUserPermissions(req);
    const canAll =
      req.userPermissions?.includes("ADMIN_OVERRIDE") ||
      req.userPermissions?.includes("documents:view:all");
    const canDept = req.userPermissions?.includes("documents:view:dept");
    if (!canAll) {
      if (canDept && req.user.departmentId) {
        where.meeting = { departmentId: req.user.departmentId };
      } else {
        where.OR = [
          { uploadedById: req.user.userId },
          { meeting: { OR: [{ organizerId: req.user.userId }, { participants: { some: { userId: req.user.userId } } }] } },
        ];
      }
    }
  }

  return prisma.document.findMany({
    where,
    include: {
      uploadedBy: { select: { id: true, name: true } },
      meeting: {
        select: {
          id: true,
          title: true,
          code: true,
          department: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

/**
 * Upload document for a meeting
 */
export async function uploadDocument(meetingId: string, file: Express.Multer.File, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: {
      id: true,
      status: true,
      departmentId: true,
      organizerId: true,
      participants: { select: { userId: true } },
    },
  });
  if (!meeting) {
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new HttpError(404, "Meeting not found.");
  }

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) {
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new HttpError(403, lockError);
  }

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "meetings", "edit", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
    participantIds: meeting.participants.map((p) => p.userId),
  })) {
    if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new HttpError(403, "You do not have permission to upload documents to this meeting outside your ownership scope.");
  }

  return prisma.document.create({
    data: {
      fileName: file.originalname,
      fileType: file.mimetype,
      fileSize: file.size,
      storedName: file.filename,
      filePath: `/uploads/${encodeURIComponent(file.filename)}`,
      meetingId: meeting.id,
      uploadedById: req.user!.userId,
    },
    include: { uploadedBy: { select: { id: true, name: true } } },
  });
}

/**
 * Get document details and path for download
 */
export async function getDocumentDownloadInfo(meetingId: string, documentId: string, req: AuthedRequest) {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, meetingId },
    include: {
      meeting: {
        select: {
          departmentId: true,
          organizerId: true,
          participants: { select: { userId: true } },
        },
      },
    },
  });
  if (!doc || !doc.storedName) {
    throw new HttpError(404, "Document not found.");
  }

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "documents", "view", {
    departmentId: doc.meeting.departmentId,
    ownerId: doc.uploadedById,
    participantIds: [
      doc.meeting.organizerId,
      ...doc.meeting.participants.map((p) => p.userId),
    ],
  })) {
    throw new HttpError(403, "You do not have permission to download this document outside your ownership scope.");
  }

  const filePath = resolveFilePath(doc.storedName);
  if (!fs.existsSync(filePath)) {
    throw new HttpError(404, "File is no longer available.");
  }

  return { filePath, fileName: doc.fileName };
}

/**
 * Get document details and path for inline view
 */
export async function getDocumentViewInfo(meetingId: string, documentId: string, req: AuthedRequest) {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, meetingId },
    include: {
      meeting: {
        select: {
          departmentId: true,
          organizerId: true,
          participants: { select: { userId: true } },
        },
      },
    },
  });
  if (!doc || !doc.storedName) {
    throw new HttpError(404, "Document not found.");
  }

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "documents", "view", {
    departmentId: doc.meeting.departmentId,
    ownerId: doc.uploadedById,
    participantIds: [
      doc.meeting.organizerId,
      ...doc.meeting.participants.map((p) => p.userId),
    ],
  })) {
    throw new HttpError(403, "You do not have permission to view this document outside your ownership scope.");
  }

  const filePath = resolveFilePath(doc.storedName);
  if (!fs.existsSync(filePath)) {
    throw new HttpError(404, "File is no longer available.");
  }

  return {
    filePath,
    fileName: doc.fileName,
    fileType: doc.fileType || "application/octet-stream",
  };
}

/**
 * Delete a document by meetingId and documentId
 */
export async function deleteDocument(meetingId: string, documentId: string, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, status: true, departmentId: true, organizerId: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  const doc = await prisma.document.findFirst({
    where: { id: documentId, meetingId },
  });
  if (!doc) throw new HttpError(404, "Document not found.");

  if (!checkOwnershipAccess(req, "documents", "delete", {
    departmentId: meeting.departmentId,
    ownerId: doc.uploadedById,
  })) {
    throw new HttpError(403, "You do not have permission to delete this document outside your ownership scope.");
  }

  if (doc.storedName) {
    const filePath = resolveFilePath(doc.storedName);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  await prisma.document.delete({ where: { id: doc.id } });
}

/**
 * Global document delete by documentId
 */
export async function deleteDocumentGlobal(documentId: string, req: AuthedRequest) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: { meeting: { select: { id: true, status: true, departmentId: true, organizerId: true } } },
  });
  if (!doc) throw new HttpError(404, "Document not found.");

  const lockError = checkMeetingLock(doc.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "documents", "delete", {
    departmentId: doc.meeting.departmentId,
    ownerId: doc.uploadedById,
  })) {
    throw new HttpError(403, "You do not have permission to delete this document outside your ownership scope.");
  }

  if (doc.storedName) {
    const filePath = resolveFilePath(doc.storedName);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  await prisma.document.delete({ where: { id: doc.id } });
}

