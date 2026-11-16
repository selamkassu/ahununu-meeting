import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma";
import { USER_STATUSES } from "../../utils/enums";
import { logAuditEvent } from "../../utils/audit";
import { markAdminNotificationsForUserRead } from "../../lib/adminNotifications";
import { sendAccountApprovedEmail } from "../../utils/email";

export const userInclude = {
  department: true,
  role: {
    include: {
      permissions: { select: { permission: true } },
    },
  },
};

export function safeUser(user: any) {
  const { passwordHash, role, ...rest } = user;
  return {
    ...rest,
    role: {
      id: role.id,
      name: role.name,
      code: role.code,
      description: role.description,
      isSystem: role.isSystem,
      permissions: role.permissions.map((p: any) => p.permission),
    },
  };
}

export async function getPendingApprovalsCount() {
  return prisma.user.count({
    where: { status: "PENDING" },
  });
}

export async function getPendingApprovals() {
  const pendingUsers = await prisma.user.findMany({
    where: { status: "PENDING" },
    include: userInclude,
    orderBy: { createdAt: "desc" },
  });
  return pendingUsers.map(safeUser);
}

export async function approveUser(
  userId: string,
  payload: { roleId: string; departmentId?: string | null; jobTitle?: string | null },
  actor: { userId: string; roleCode?: string; email?: string }
) {
  const targetUser = await prisma.user.findUnique({
    where: { id: userId },
    include: userInclude,
  });

  if (!targetUser) {
    const error: any = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }

  if (targetUser.status !== "PENDING") {
    const error: any = new Error("This user account is not pending approval.");
    error.statusCode = 400;
    throw error;
  }

  const selectedRole = await prisma.role.findUnique({
    where: { id: payload.roleId },
  });

  if (!selectedRole || !selectedRole.isActive) {
    const error: any = new Error("Selected role is invalid or inactive.");
    error.statusCode = 400;
    throw error;
  }

  if (selectedRole.code === "UNASSIGNED") {
    const error: any = new Error("Cannot assign UNASSIGNED role upon approval. Please select a valid role.");
    error.statusCode = 400;
    throw error;
  }

  let validatedDeptId: string | null = targetUser.departmentId;
  if (payload.departmentId !== undefined) {
    if (payload.departmentId === null || payload.departmentId === "") {
      validatedDeptId = null;
    } else {
      const dept = await prisma.department.findUnique({ where: { id: payload.departmentId } });
      if (dept) validatedDeptId = dept.id;
    }
  }

  const updatedUser = await prisma.user.update({
    where: { id: targetUser.id },
    data: {
      status: "ACTIVE",
      isActive: true,
      roleId: selectedRole.id,
      departmentId: validatedDeptId,
      jobTitle: payload.jobTitle !== undefined ? (payload.jobTitle?.trim() || null) : targetUser.jobTitle,
    },
    include: userInclude,
  });

  await markAdminNotificationsForUserRead(targetUser.id).catch(() => {});
  await prisma.notification.updateMany({
    where: {
      type: "USER_PENDING_APPROVAL",
      message: { contains: targetUser.email },
      isRead: false,
    },
    data: { isRead: true },
  }).catch(() => {});

  await prisma.notification.create({
    data: {
      userId: targetUser.id,
      type: "ACCOUNT_APPROVED",
      title: "Account Approved & Role Assigned",
      message: `Your account has been approved and assigned the role "${selectedRole.name}". You now have full access to Ahununu Logistics Portal.`,
      link: "/",
    },
  }).catch(() => {});

  const approverName = actor.roleCode === "SYSTEM_ADMIN" ? "System Administrator" : "Administrator";
  sendAccountApprovedEmail({
    userName: updatedUser.name,
    userEmail: updatedUser.email,
    roleName: selectedRole.name,
    departmentName: (updatedUser as any).department?.name ?? null,
    approvedByName: approverName,
  }).catch((e) => console.error("[UserApprove] Failed to send email:", e?.message || e));

  logAuditEvent({
    level: "INFO",
    action: "USER_APPROVED_AND_ROLE_ASSIGNED",
    actorId: actor.userId,
    actorEmail: actor.email,
    resource: "User",
    resourceId: targetUser.id,
    details: {
      assignedRoleId: selectedRole.id,
      assignedRoleName: selectedRole.name,
      assignedRoleCode: selectedRole.code,
      departmentId: validatedDeptId,
    },
  });

  return {
    message: `User ${updatedUser.name} has been approved with role ${selectedRole.name}. Account is now Active!`,
    user: safeUser(updatedUser),
  };
}

export async function rejectUser(userId: string, reason: string | undefined, actorId: string | undefined) {
  const targetUser = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!targetUser) {
    const error: any = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }

  const updatedUser = await prisma.user.update({
    where: { id: targetUser.id },
    data: {
      status: "DEACTIVATED",
      isActive: false,
    },
    include: userInclude,
  });

  await markAdminNotificationsForUserRead(targetUser.id).catch(() => {});
  await prisma.notification.updateMany({
    where: {
      type: "USER_PENDING_APPROVAL",
      message: { contains: targetUser.email },
      isRead: false,
    },
    data: { isRead: true },
  }).catch(() => {});

  logAuditEvent({
    level: "WARN",
    action: "USER_APPROVAL_REJECTED",
    actorId,
    resource: "User",
    resourceId: targetUser.id,
    details: { reason: reason || "Declined by administrator" },
  });

  return {
    message: `Registration for ${targetUser.name} has been declined.`,
    user: safeUser(updatedUser),
  };
}

export async function listUsers(query: any) {
  const { departmentId, roleId, status, q } = query;
  const users = await prisma.user.findMany({
    where: {
      departmentId: typeof departmentId === "string" ? departmentId : undefined,
      roleId: typeof roleId === "string" ? roleId : undefined,
      status: typeof status === "string" ? status : undefined,
      name: typeof q === "string" && q ? { contains: q, mode: "insensitive" } : undefined,
    },
    include: userInclude,
    orderBy: { name: "asc" },
  });
  return users.map(safeUser);
}

export async function getUserById(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    include: userInclude,
  });
  if (!user) {
    const error: any = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }
  return safeUser(user);
}

export async function createUser(data: any) {
  const { password, status, ...rest } = data;
  const passwordHash = await bcrypt.hash(password, 10);
  const userStatus = status || "ACTIVE";

  const roleExists = await prisma.role.findUnique({ where: { id: rest.roleId } });
  if (!roleExists) {
    const error: any = new Error("Selected role does not exist.");
    error.statusCode = 400;
    throw error;
  }

  const user = await prisma.user.create({
    data: {
      ...rest,
      status: userStatus,
      isActive: userStatus === "ACTIVE",
      passwordHash,
    },
    include: userInclude,
  });
  return safeUser(user);
}

export async function updateUser(id: string, payload: any) {
  const existingUser = await prisma.user.findUnique({
    where: { id },
    include: { role: true },
  });
  if (!existingUser) {
    const error: any = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }

  const { password, status, isActive, ...rest } = payload;
  const dataToUpdate: any = { ...rest };

  if (password) {
    dataToUpdate.passwordHash = await bcrypt.hash(password, 10);
  }

  let assigningNewOperationalRole = false;

  if (rest.roleId) {
    const roleExists = await prisma.role.findUnique({ where: { id: rest.roleId } });
    if (!roleExists) {
      const error: any = new Error("Selected role does not exist.");
      error.statusCode = 400;
      throw error;
    }
    if (roleExists.code === "UNASSIGNED") {
      const error: any = new Error("Cannot assign UNASSIGNED role. Please select an operational role (e.g. Participant, Admin).");
      error.statusCode = 400;
      throw error;
    }
    if (existingUser.role?.code === "UNASSIGNED") {
      assigningNewOperationalRole = true;
    }
  } else if (existingUser.role?.code === "UNASSIGNED" && (status === "ACTIVE" || isActive === true)) {
    const error: any = new Error("Please select an operational role before activating this user account.");
    error.statusCode = 400;
    throw error;
  }

  if (status !== undefined) {
    dataToUpdate.status = status;
    dataToUpdate.isActive = status === "ACTIVE";
  } else if (isActive !== undefined) {
    dataToUpdate.isActive = isActive;
    dataToUpdate.status = isActive ? "ACTIVE" : "SUSPENDED";
  }

  if (assigningNewOperationalRole) {
    if (dataToUpdate.status === undefined && existingUser.status === "PENDING") {
      dataToUpdate.status = "ACTIVE";
      dataToUpdate.isActive = true;
    }
    await markAdminNotificationsForUserRead(existingUser.id).catch(() => {});
    await prisma.notification.updateMany({
      where: {
        type: "USER_PENDING_APPROVAL",
        message: { contains: existingUser.email },
        isRead: false,
      },
      data: { isRead: true },
    }).catch(() => {});
  }

  const user = await prisma.user.update({
    where: { id },
    data: dataToUpdate,
    include: userInclude,
  });
  return safeUser(user);
}

export async function updateUserStatus(id: string, status: string) {
  const user = await prisma.user.update({
    where: { id },
    data: {
      status,
      isActive: status === "ACTIVE",
    },
    include: userInclude,
  });
  return safeUser(user);
}

export async function deleteUser(targetId: string, actorId: string | undefined) {
  if (actorId === targetId) {
    const error: any = new Error("You cannot delete your own account.");
    error.statusCode = 400;
    throw error;
  }

  const user = await prisma.user.findUnique({
    where: { id: targetId },
    include: {
      _count: {
        select: {
          organizedMeetings: true,
          approvedMeetings: true,
          minutesAuthored: true,
          participantSignatures: true,
          headOfDepartments: true,
          assignedActions: true,
          actionAssignments: true,
          participations: true,
        },
      },
    },
  });

  if (!user) {
    const error: any = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }

  const counts = user._count;
  const blockers: string[] = [];
  if (counts.organizedMeetings > 0) blockers.push(`${counts.organizedMeetings} organized meeting(s)`);
  if (counts.approvedMeetings > 0) blockers.push(`${counts.approvedMeetings} approved meeting(s)`);
  if (counts.minutesAuthored > 0) blockers.push(`${counts.minutesAuthored} authored meeting minutes`);
  if (counts.participantSignatures > 0) blockers.push(`${counts.participantSignatures} formal digital signature(s)`);
  if (counts.headOfDepartments > 0) blockers.push(`Department Head role`);

  if (blockers.length > 0) {
    const error: any = new Error(
      `Cannot permanently delete user because they are tied to historical corporate records (${blockers.join(", ")}). To preserve legal auditability, please change their status to DEACTIVATED or SUSPENDED instead.`
    );
    error.statusCode = 409;
    error.isHistoricalRecord = true;
    throw error;
  }

  await prisma.actionItemAssignee.deleteMany({ where: { userId: targetId } });
  await prisma.actionItem.updateMany({
    where: { assignedToId: targetId },
    data: { assignedToId: null },
  });
  await prisma.notification.deleteMany({ where: { userId: targetId } });
  await prisma.meetingParticipant.deleteMany({ where: { userId: targetId } });
  await prisma.user.delete({ where: { id: targetId } });

  logAuditEvent({
    level: "INFO",
    action: "USER_DELETED",
    actorId,
    resource: "User",
    resourceId: targetId,
    details: { name: user.name, email: user.email },
  });
}

