import { prisma } from "../../lib/prisma";
import { AuthedRequest } from "../../middleware/auth";
import { isOverdue, isLockedMeetingStatus } from "../../utils/enums";
import { checkOwnershipAccess, ensureUserPermissions } from "../../utils/ownership";
import { getNextCode, getNextCodes } from "../../utils/codes";
import { sendActionItemAssignedEmail } from "../../utils/email";

export const ACTION_INCLUDE = {
  assignedTo: { select: { id: true, name: true, avatarColor: true, email: true } },
  assignees: {
    include: {
      user: { select: { id: true, name: true, avatarColor: true, email: true } },
    },
  },
  department: { select: { id: true, name: true } },
  meeting: { select: { id: true, title: true, code: true, status: true, organizerId: true } },
  decision: { select: { id: true, title: true, code: true } },
} as const;

export function shapeActionItem(i: any) {
  const assigneesList = (i.assignees || []).map((a: any) => a.user).filter(Boolean);
  if (assigneesList.length === 0 && i.assignedTo) {
    assigneesList.push(i.assignedTo);
  }
  const primaryAssignee = i.assignedTo || assigneesList[0] || {
    id: "",
    name: "Unassigned",
    avatarColor: "#005f56",
    email: "",
  };

  return {
    ...i,
    assignedTo: primaryAssignee,
    assignees: assigneesList,
    overdue: isOverdue(i.status, i.deadline),
  };
}

export async function listActionItems(query: any, req: AuthedRequest) {
  const { status, departmentId, assignedToId, overdue, priority, mine } = query;
  const andConditions: any[] = [];
  if (typeof status === "string" && status) andConditions.push({ status });
  if (typeof departmentId === "string" && departmentId) andConditions.push({ departmentId });
  if (typeof priority === "string" && priority) andConditions.push({ priority });

  if (typeof assignedToId === "string" && assignedToId) {
    andConditions.push({
      OR: [
        { assignedToId: assignedToId },
        { assignees: { some: { userId: assignedToId } } },
      ],
    });
  }

  if (mine === "true" && req.user) {
    andConditions.push({
      OR: [
        { assignedToId: req.user.userId },
        { assignees: { some: { userId: req.user.userId } } },
      ],
    });
  }

  // 3-Tier Ownership Access Filter
  if (req.user) {
    await ensureUserPermissions(req);
    const canViewAll =
      req.userPermissions?.includes("ADMIN_OVERRIDE") ||
      req.userPermissions?.includes("action_items:view:all");
    const canViewDept = req.userPermissions?.includes("action_items:view:dept");

    if (!canViewAll) {
      if (canViewDept && req.user.departmentId && mine !== "true") {
        andConditions.push({ departmentId: req.user.departmentId });
      } else {
        andConditions.push({
          OR: [
            { assignedToId: req.user.userId },
            { assignees: { some: { userId: req.user.userId } } },
          ],
        });
      }
    }
  }

  const where = andConditions.length > 0 ? { AND: andConditions } : {};

  const items = (await prisma.actionItem.findMany({
    where,
    include: ACTION_INCLUDE,
    orderBy: { deadline: "asc" },
  })) as any[];

  const shaped = items.map(shapeActionItem);
  return overdue === "true" ? shaped.filter((i) => i.overdue) : shaped;
}

export async function createActionItem(data: any, req: AuthedRequest) {
  // Gather unique target user IDs (from assigneeIds or assignedToId)
  const rawAssignees = [
    ...(data.assigneeIds || []),
    ...(data.assignedToId ? [data.assignedToId] : []),
  ];
  const targetUserIds = Array.from(new Set(rawAssignees)).filter(Boolean);

  if (targetUserIds.length === 0) {
    const error: any = new Error("Please select at least one assignee for this action item.");
    error.statusCode = 400;
    throw error;
  }

  // Enforce meeting lock
  const meeting = await prisma.meeting.findUnique({
    where: { id: data.meetingId },
    select: { id: true, title: true, status: true, departmentId: true, organizerId: true },
  });
  await ensureUserPermissions(req);
  if (meeting && isLockedMeetingStatus(meeting.status)) {
    const error: any = new Error(
      `Meeting is locked (${meeting.status.replace("_", " ")}). Cannot assign new action items. The meeting must be unlocked first by an administrator with ADMIN_OVERRIDE permission providing a reason.`
    );
    error.statusCode = 403;
    throw error;
  }

  // Enforce that deadline cannot be in the past
  const deadlineDate = new Date(data.deadline);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  if (deadlineDate.getTime() < startOfToday.getTime()) {
    const error: any = new Error("Action item deadline cannot be in the past.");
    error.statusCode = 400;
    throw error;
  }

  // Resolve assigner name
  const assigner = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { name: true },
  });
  const assignerName = assigner?.name || "Meeting Organizer";
  const deadlineFormatted = deadlineDate.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  // Resolve departmentId
  let deptId = data.departmentId || meeting?.departmentId;
  if (!deptId) {
    const firstUser = await prisma.user.findUnique({
      where: { id: targetUserIds[0] },
      select: { departmentId: true },
    });
    deptId = firstUser?.departmentId || "";
  }
  if (!deptId) {
    const firstDept = await prisma.department.findFirst({ select: { id: true } });
    deptId = firstDept?.id || "";
  }

  const assignmentMode = data.assignmentMode || "SHARED";

  // Mode: INDIVIDUAL -> create separate action item for each selected user
  if (assignmentMode === "INDIVIDUAL" && targetUserIds.length > 1) {
    const createdItems: any[] = [];
    const generatedCodes = await getNextCodes("ACT", targetUserIds.length);

    for (let i = 0; i < targetUserIds.length; i++) {
      const userId = targetUserIds[i];
      let userDeptId = deptId;
      const userObj = await prisma.user.findUnique({ where: { id: userId }, select: { departmentId: true } });
      if (userObj?.departmentId) userDeptId = userObj.departmentId;

      const item = await prisma.actionItem.create({
        data: {
          code: generatedCodes[i],
          meetingId: data.meetingId,
          decisionId: data.decisionId || undefined,
          title: data.title,
          description: data.description,
          assignedToId: userId,
          departmentId: userDeptId,
          priority: data.priority,
          deadline: deadlineDate,
          assignees: {
            create: [{ userId }],
          },
        },
        include: ACTION_INCLUDE,
      });

      await prisma.notification.create({
        data: {
          userId,
          type: "ACTION_ASSIGNED",
          title: "New action item assigned",
          message: `"${item.title}" (${item.code}) is due ${new Date(item.deadline).toDateString()}.`,
          link: `/action-items/${item.id}`,
        },
      });

      // Send email strictly to this assigned individual
      if (item.assignedTo?.email) {
        console.log(`[ActionItem:Create] Dispatching assignment email to ${item.assignedTo.email} for "${item.title}"`);
        sendActionItemAssignedEmail({
          assignees: [{ email: item.assignedTo.email, name: item.assignedTo.name || "Assignee" }],
          taskTitle: item.title,
          deadline: deadlineFormatted,
          priority: item.priority,
          meetingTitle: meeting?.title || "Meeting",
          assignedByName: assignerName,
          meetingId: data.meetingId,
          taskCode: item.code,
          description: item.description || undefined,
        }).catch((err) => console.error("[ActionItem:Create] Email error:", err));
      }

      createdItems.push(shapeActionItem(item));
    }

    return {
      ...createdItems[0],
      createdItems,
      multipleCreated: true,
      count: createdItems.length,
    };
  }

  // Mode: SHARED (or single user) -> 1 action item with all assignees
  const itemCode = await getNextCode("ACT");
  const item = await prisma.actionItem.create({
    data: {
      code: itemCode,
      meetingId: data.meetingId,
      decisionId: data.decisionId || undefined,
      title: data.title,
      description: data.description,
      assignedToId: targetUserIds[0], // primary assignee for backward compat
      departmentId: deptId,
      priority: data.priority,
      deadline: deadlineDate,
      assignees: {
        create: targetUserIds.map((userId) => ({ userId })),
      },
    },
    include: ACTION_INCLUDE,
  });

  // Notify ALL assigned users
  for (const uid of targetUserIds) {
    await prisma.notification.create({
      data: {
        userId: uid,
        type: "ACTION_ASSIGNED",
        title: "New action item assigned",
        message: `"${item.title}" (${item.code}) is due ${new Date(item.deadline).toDateString()}.`,
        link: `/action-items/${item.id}`,
      },
    });
  }

  // Send email strictly to each designated assignee
  const assigneesToSend = (item.assignees || []).map((a: any) => a.user).filter((u: any) => u && u.email);
  if (assigneesToSend.length === 0 && item.assignedTo?.email) {
    assigneesToSend.push(item.assignedTo);
  }
  console.log(`[ActionItem:Create] Dispatching shared assignment email for "${item.title}" to ${assigneesToSend.length} assignee(s):`, assigneesToSend.map((u: any) => u.email));
  for (const u of assigneesToSend) {
    sendActionItemAssignedEmail({
      assignees: [{ email: u.email, name: u.name || "Assignee" }],
      taskTitle: item.title,
      deadline: deadlineFormatted,
      priority: item.priority,
      meetingTitle: meeting?.title || "Meeting",
      assignedByName: assignerName,
      meetingId: data.meetingId,
      taskCode: item.code,
      description: item.description || undefined,
    }).catch((err) => console.error("[ActionItem:Create] Email error:", err));
  }

  return shapeActionItem(item);
}

export async function batchCreateActionItems(payload: { meetingId: string; items: any[] }, req: AuthedRequest) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: payload.meetingId },
    select: { id: true, title: true, status: true, departmentId: true, organizerId: true },
  });
  if (!meeting) {
    const error: any = new Error("Meeting not found.");
    error.statusCode = 404;
    throw error;
  }

  await ensureUserPermissions(req);
  if (isLockedMeetingStatus(meeting.status)) {
    const error: any = new Error(
      `Meeting is locked (${meeting.status.replace("_", " ")}). The meeting must be unlocked first by an administrator with ADMIN_OVERRIDE permission providing a reason.`
    );
    error.statusCode = 403;
    throw error;
  }

  // Resolve assigner name
  const assigner = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { name: true },
  });
  const assignerName = assigner?.name || "Meeting Organizer";

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  // Calculate how many codes are needed
  let totalCodesNeeded = 0;
  for (const itemData of payload.items) {
    const rawAssignees = Array.from(new Set(itemData.assigneeIds)).filter(Boolean);
    if (rawAssignees.length === 0) continue;
    const assignmentMode = itemData.assignmentMode || "SHARED";
    if (assignmentMode === "INDIVIDUAL" && rawAssignees.length > 1) {
      totalCodesNeeded += rawAssignees.length;
    } else {
      totalCodesNeeded += 1;
    }
  }

  const batchCodes = await getNextCodes("ACT", totalCodesNeeded);
  let codeIndex = 0;
  const createdList: any[] = [];

  for (const itemData of payload.items) {
    const rawAssignees = Array.from(new Set(itemData.assigneeIds)).filter(Boolean) as string[];
    if (rawAssignees.length === 0) continue;

    const deadlineDate = new Date(itemData.deadline);
    if (deadlineDate.getTime() < startOfToday.getTime()) {
      const error: any = new Error(`Deadline for "${itemData.title}" cannot be in the past.`);
      error.statusCode = 400;
      throw error;
    }

    const deadlineFormatted = deadlineDate.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    const assignmentMode = itemData.assignmentMode || "SHARED";

    if (assignmentMode === "INDIVIDUAL" && rawAssignees.length > 1) {
      for (const uid of rawAssignees) {
        const itemCode = batchCodes[codeIndex++] || (await getNextCode("ACT"));
        let uDeptId = meeting.departmentId;
        const u = await prisma.user.findUnique({ where: { id: uid }, select: { departmentId: true } });
        if (u?.departmentId) uDeptId = u.departmentId;

        const it = await prisma.actionItem.create({
          data: {
            code: itemCode,
            meetingId: payload.meetingId,
            decisionId: itemData.decisionId || undefined,
            title: itemData.title,
            description: itemData.description,
            assignedToId: uid,
            departmentId: uDeptId,
            priority: itemData.priority || "MEDIUM",
            deadline: deadlineDate,
            assignees: {
              create: [{ userId: uid }],
            },
          },
          include: ACTION_INCLUDE,
        });

        await prisma.notification.create({
          data: {
            userId: uid,
            type: "ACTION_ASSIGNED",
            title: "New action item assigned",
            message: `"${it.title}" (${it.code}) is due ${new Date(it.deadline).toDateString()}.`,
            link: `/action-items/${it.id}`,
          },
        });

        // Send email strictly to this assigned individual
        if (it.assignedTo?.email) {
          sendActionItemAssignedEmail({
            assignees: [{ email: it.assignedTo.email, name: it.assignedTo.name || "Assignee" }],
            taskTitle: it.title,
            deadline: deadlineFormatted,
            priority: it.priority,
            meetingTitle: meeting.title || "Meeting",
            assignedByName: assignerName,
            meetingId: payload.meetingId,
            taskCode: it.code,
            description: it.description || undefined,
          }).catch(console.error);
        }

        createdList.push(shapeActionItem(it));
      }
    } else {
      const itemCode = batchCodes[codeIndex++] || (await getNextCode("ACT"));
      let uDeptId = meeting.departmentId;
      const u = await prisma.user.findUnique({ where: { id: rawAssignees[0] }, select: { departmentId: true } });
      if (u?.departmentId) uDeptId = u.departmentId;

      const it = await prisma.actionItem.create({
        data: {
          code: itemCode,
          meetingId: payload.meetingId,
          decisionId: itemData.decisionId || undefined,
          title: itemData.title,
          description: itemData.description,
          assignedToId: rawAssignees[0],
          departmentId: uDeptId,
          priority: itemData.priority || "MEDIUM",
          deadline: deadlineDate,
          assignees: {
            create: rawAssignees.map((userId) => ({ userId })),
          },
        },
        include: ACTION_INCLUDE,
      });

      for (const uid of rawAssignees) {
        await prisma.notification.create({
          data: {
            userId: uid,
            type: "ACTION_ASSIGNED",
            title: "New action item assigned",
            message: `"${it.title}" (${it.code}) is due ${new Date(it.deadline).toDateString()}.`,
            link: `/action-items/${it.id}`,
          },
        });
      }

      // Send email strictly to each designated assignee
      const assigneesToSend = (it.assignees || []).map((a: any) => a.user).filter((u: any) => u && u.email);
      if (assigneesToSend.length === 0 && it.assignedTo?.email) {
        assigneesToSend.push(it.assignedTo);
      }
      for (const u of assigneesToSend) {
        sendActionItemAssignedEmail({
          assignees: [{ email: u.email, name: u.name || "Assignee" }],
          taskTitle: it.title,
          deadline: deadlineFormatted,
          priority: it.priority,
          meetingTitle: meeting.title || "Meeting",
          assignedByName: assignerName,
          meetingId: payload.meetingId,
          taskCode: it.code,
          description: it.description || undefined,
        }).catch(console.error);
      }

      createdList.push(shapeActionItem(it));
    }
  }

  return { createdItems: createdList, count: createdList.length };
}

export async function getActionItemById(id: string, req: AuthedRequest) {
  const item = await prisma.actionItem.findUnique({
    where: { id },
    include: ACTION_INCLUDE,
  });
  if (!item) {
    const error: any = new Error("Action item not found.");
    error.statusCode = 404;
    throw error;
  }

  await ensureUserPermissions(req);
  const isAssignee =
    item.assignedToId === req.user?.userId ||
    item.assignees?.some((a) => a.userId === req.user?.userId);

  if (
    !checkOwnershipAccess(req, "action_items", "view", {
      departmentId: item.departmentId,
      ownerId: item.assignedToId || undefined,
      participantIds: [
        ...(item.meeting?.organizerId ? [item.meeting.organizerId] : []),
        ...item.assignees.map((a) => a.userId),
      ],
    }) &&
    !isAssignee
  ) {
    const error: any = new Error("You do not have permission to view this action item outside your ownership scope.");
    error.statusCode = 403;
    throw error;
  }

  return shapeActionItem(item);
}

export async function updateActionItem(id: string, payload: any, req: AuthedRequest) {
  const existing = await prisma.actionItem.findUnique({
    where: { id },
    include: {
      assignees: true,
      meeting: { select: { status: true, organizerId: true, departmentId: true } },
    },
  });
  if (!existing) {
    const error: any = new Error("Action item not found.");
    error.statusCode = 404;
    throw error;
  }

  // 3-Tier Ownership Permission Check for editing action items
  await ensureUserPermissions(req);
  const hasOverride = req.userPermissions?.includes("ADMIN_OVERRIDE");
  const isAssignee =
    existing.assignedToId === req.user?.userId ||
    existing.assignees.some((a) => a.userId === req.user?.userId);

  const isOrganizer = existing.meeting?.organizerId === req.user?.userId;

  if (!hasOverride) {
    const hasEditAll =
      req.userPermissions?.includes("action_items:edit:all") ||
      req.userPermissions?.includes("meetings:edit:all");
    const hasEditDept =
      (req.userPermissions?.includes("action_items:edit:dept") ||
        req.userPermissions?.includes("meetings:edit:dept")) &&
      req.user?.departmentId === existing.departmentId;
    const hasEditOwn =
      (req.userPermissions?.includes("action_items:edit:own") ||
        req.userPermissions?.includes("meetings:edit:own")) &&
      (isAssignee || isOrganizer);

    if (!hasEditAll && !hasEditDept && !hasEditOwn && !isAssignee && !isOrganizer) {
      const error: any = new Error("You do not have permission to edit this action item.");
      error.statusCode = 403;
      throw error;
    }
  }

  const hasStructuralEdits = Boolean(
    payload.title !== undefined ||
    payload.description !== undefined ||
    payload.deadline !== undefined ||
    payload.priority !== undefined ||
    payload.assignedToId !== undefined ||
    payload.assigneeIds !== undefined
  );

  if (
    existing.meeting &&
    (isLockedMeetingStatus(existing.meeting.status) || existing.meeting.status === "COMPLETED") &&
    hasStructuralEdits
  ) {
    const error: any = new Error(
      `Meeting is ${existing.meeting.status.toLowerCase().replace("_", " ")}. Action item details cannot be edited once the meeting is completed or locked. Only action item status updates are allowed.`
    );
    error.statusCode = 403;
    throw error;
  }

  const { deadline, assigneeIds, ...rest } = payload;
  const data: any = { ...rest };

  if (deadline) {
    const deadlineDate = new Date(deadline);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (deadlineDate.getTime() < startOfToday.getTime()) {
      const error: any = new Error("Action item deadline cannot be in the past.");
      error.statusCode = 400;
      throw error;
    }
    data.deadline = deadlineDate;
  }
  if (rest.status === "COMPLETED") {
    data.completedAt = new Date();
    data.progressPercent = 100;
  }
  if (rest.status && rest.status !== "COMPLETED") {
    data.completedAt = null;
  }

  // Handle multi-user assignee updates if assigneeIds is provided
  if (assigneeIds !== undefined) {
    const uniqueIds = Array.from(new Set(assigneeIds)).filter(Boolean) as string[];
    if (uniqueIds.length > 0) {
      data.assignedToId = uniqueIds[0];
      await prisma.actionItemAssignee.deleteMany({ where: { actionItemId: id } });
      data.assignees = {
        create: uniqueIds.map((userId) => ({ userId })),
      };
    }
  }

  const item = await prisma.actionItem.update({
    where: { id },
    data,
    include: ACTION_INCLUDE,
  });

  // Notify newly assigned users via email and in-app notification
  if (assigneeIds !== undefined || rest.assignedToId !== undefined) {
    try {
      const oldAssigneeSet = new Set<string>([
        ...(existing.assignedToId ? [existing.assignedToId] : []),
        ...existing.assignees.map((a) => a.userId),
      ]);
      const currentAssignees = [
        ...(item.assignedTo ? [item.assignedTo] : []),
        ...(item.assignees || []).map((a: any) => a.user),
      ].filter(Boolean);

      const newlyAssigned = currentAssignees.filter(
        (u: any) => u.id && !oldAssigneeSet.has(u.id) && u.email
      );

      if (newlyAssigned.length > 0) {
        const deadlineFormatted = new Date(item.deadline).toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        const assigner = await prisma.user.findUnique({
          where: { id: req.user!.userId },
          select: { name: true },
        });
        const assignerName = assigner?.name || "Meeting Lead";
        const meeting = await prisma.meeting.findUnique({
          where: { id: item.meetingId },
          select: { title: true },
        });

        for (const u of newlyAssigned) {
          sendActionItemAssignedEmail({
            assignees: [{ email: u.email, name: u.name || "Assignee" }],
            taskTitle: item.title,
            deadline: deadlineFormatted,
            priority: item.priority,
            meetingTitle: meeting?.title || "Meeting",
            assignedByName: assignerName,
            meetingId: item.meetingId,
            taskCode: item.code,
            description: item.description || undefined,
          }).catch((err) => console.error("[ActionItem:Update] Email error:", err));
        }
      }
    } catch (notifyErr) {
      console.error("[ActionItem:Update] Error sending assignee update emails:", notifyErr);
    }
  }

  return shapeActionItem(item);
}

export async function deleteActionItem(id: string, req: AuthedRequest) {
  const existing = await prisma.actionItem.findUnique({
    where: { id },
    include: {
      assignees: true,
      meeting: { select: { status: true, organizerId: true, departmentId: true } },
    },
  });
  if (!existing) {
    const error: any = new Error("Action item not found.");
    error.statusCode = 404;
    throw error;
  }

  await ensureUserPermissions(req);
  const hasDeleteOverride = req.userPermissions?.includes("ADMIN_OVERRIDE");
  const isOrganizer = existing.meeting?.organizerId === req.user?.userId;
  const isAssignee =
    existing.assignedToId === req.user?.userId ||
    existing.assignees.some((a) => a.userId === req.user?.userId);

  const hasDeleteAll =
    req.userPermissions?.includes("action_items:delete:all") ||
    req.userPermissions?.includes("meetings:edit:all");
  const hasDeleteDept =
    (req.userPermissions?.includes("action_items:delete:dept") ||
      req.userPermissions?.includes("meetings:edit:dept")) &&
    req.user?.departmentId === existing.departmentId;
  const hasDeleteOwn =
    (req.userPermissions?.includes("action_items:delete:own") ||
      req.userPermissions?.includes("meetings:edit:own")) &&
    (isAssignee || isOrganizer);

  if (!hasDeleteOverride && !hasDeleteAll && !hasDeleteDept && !hasDeleteOwn && !isAssignee && !isOrganizer) {
    const error: any = new Error("You do not have permission to delete this action item.");
    error.statusCode = 403;
    throw error;
  }

  // Enforce meeting lock
  if (existing.meeting && isLockedMeetingStatus(existing.meeting.status)) {
    const error: any = new Error(
      `Meeting is locked (${existing.meeting.status.replace("_", " ")}). Action items cannot be deleted until the meeting is unlocked by an administrator with ADMIN_OVERRIDE permission providing a reason.`
    );
    error.statusCode = 403;
    throw error;
  }

  await prisma.actionItem.delete({ where: { id } });
}
