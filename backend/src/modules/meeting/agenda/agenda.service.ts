import { prisma } from "../../../lib/prisma";
import { AuthedRequest } from "../../../middleware/auth";
import { checkOwnershipAccess, ensureUserPermissions } from "../../../utils/ownership";
import { HttpError } from "../shared/meeting.types";
import { checkMeetingLock } from "../shared/meeting.guards";

/**
 * Cross-meeting upcoming agenda overview
 */
export async function getUpcomingAgendaOverview(req: AuthedRequest) {
  const meetingWhere: any = { date: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } };
  if (req.user) {
    await ensureUserPermissions(req);
    const canAll =
      req.userPermissions?.includes("ADMIN_OVERRIDE") ||
      req.userPermissions?.includes("meetings:view:all");
    const canDept = req.userPermissions?.includes("meetings:view:dept");
    if (!canAll) {
      if (canDept && req.user.departmentId) {
        meetingWhere.departmentId = req.user.departmentId;
      } else {
        meetingWhere.OR = [
          { organizerId: req.user.userId },
          { participants: { some: { userId: req.user.userId } } },
        ];
      }
    }
  }

  return prisma.agendaItem.findMany({
    where: { meeting: meetingWhere },
    include: {
      meeting: {
        select: {
          id: true,
          title: true,
          code: true,
          date: true,
          department: { select: { name: true } },
        },
      },
    },
    orderBy: [{ meeting: { date: "asc" } }, { order: "asc" }],
    take: 100,
  });
}

/**
 * Create agenda item
 */
export async function createAgendaItem(meetingId: string, data: any, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { id: true, status: true, departmentId: true, organizerId: true },
  });
  if (!meeting) throw new HttpError(404, "Meeting not found.");

  const lockError = checkMeetingLock(meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "meetings", "edit", {
    departmentId: meeting.departmentId,
    ownerId: meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to add agenda items to this meeting outside your ownership scope.");
  }

  const count = await prisma.agendaItem.count({
    where: { meetingId },
  });

  return prisma.agendaItem.create({
    data: {
      title: data.title,
      description: data.description?.trim() || null,
      presenter: data.presenter?.trim() || null,
      durationMin: data.durationMin ?? 15,
      order: count,
      meetingId,
    },
  });
}

/**
 * Update agenda item
 */
export async function updateAgendaItem(agendaId: string, data: any, req: AuthedRequest) {
  const existing = await prisma.agendaItem.findUnique({
    where: { id: agendaId },
    include: { meeting: { select: { status: true, departmentId: true, organizerId: true } } },
  });
  if (!existing) throw new HttpError(404, "Agenda item not found.");

  const lockError = checkMeetingLock(existing.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "meetings", "edit", {
    departmentId: existing.meeting.departmentId,
    ownerId: existing.meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to edit this agenda item outside your ownership scope.");
  }

  const dataToUpdate: any = {};
  if (data.title !== undefined) dataToUpdate.title = data.title;
  if (data.description !== undefined) {
    dataToUpdate.description = data.description?.trim() || null;
  }
  if (data.presenter !== undefined) {
    dataToUpdate.presenter = data.presenter?.trim() || null;
  }
  if (data.durationMin !== undefined) dataToUpdate.durationMin = data.durationMin;
  if (data.status !== undefined) dataToUpdate.status = data.status;
  if (data.order !== undefined) dataToUpdate.order = data.order;

  return prisma.agendaItem.update({
    where: { id: agendaId },
    data: dataToUpdate,
  });
}

/**
 * Delete agenda item
 */
export async function deleteAgendaItem(agendaId: string, req: AuthedRequest) {
  const existing = await prisma.agendaItem.findUnique({
    where: { id: agendaId },
    include: { meeting: { select: { status: true, departmentId: true, organizerId: true } } },
  });
  if (!existing) throw new HttpError(404, "Agenda item not found.");

  const lockError = checkMeetingLock(existing.meeting, req);
  if (lockError) throw new HttpError(403, lockError);

  await ensureUserPermissions(req);
  if (!checkOwnershipAccess(req, "meetings", "edit", {
    departmentId: existing.meeting.departmentId,
    ownerId: existing.meeting.organizerId,
  })) {
    throw new HttpError(403, "You do not have permission to delete this agenda item outside your ownership scope.");
  }

  await prisma.agendaItem.delete({ where: { id: agendaId } });
}

