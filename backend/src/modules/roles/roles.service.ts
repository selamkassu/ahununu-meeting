import { prisma } from "../../lib/prisma";
import { PERMISSIONS, PERMISSION_GROUPS, PERMISSION_LABELS } from "../../utils/enums";

export async function getPermissionsCatalog() {
  return {
    permissions: PERMISSIONS,
    groups: PERMISSION_GROUPS,
    labels: PERMISSION_LABELS,
  };
}

export async function listRoles(includeUnassigned = false) {
  const roles = await prisma.role.findMany({
    where: includeUnassigned ? undefined : { code: { not: "UNASSIGNED" } },
    include: {
      permissions: { select: { permission: true } },
      _count: { select: { users: true } },
    },
    orderBy: [{ name: "asc" }],
  });

  return roles.map((r) => ({
    id: r.id,
    name: r.name,
    code: r.code,
    description: r.description,
    isSystem: r.isSystem,
    isActive: r.isActive,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    permissions: r.permissions.map((p) => p.permission),
    userCount: r._count.users,
  }));
}

export async function getRoleById(id: string) {
  const role = await prisma.role.findUnique({
    where: { id },
    include: {
      permissions: { select: { permission: true } },
      _count: { select: { users: true } },
    },
  });
  if (!role) {
    const error: any = new Error("Role not found.");
    error.statusCode = 404;
    throw error;
  }

  return {
    id: role.id,
    name: role.name,
    code: role.code,
    description: role.description,
    isSystem: role.isSystem,
    isActive: role.isActive,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
    permissions: role.permissions.map((p) => p.permission),
    userCount: role._count.users,
  };
}

export async function createRole(data: {
  name: string;
  code: string;
  description?: string | null;
  permissions: string[];
}) {
  const role = await prisma.role.create({
    data: {
      name: data.name,
      code: data.code,
      description: data.description || null,
      isSystem: false,
      permissions: {
        create: data.permissions.map((p) => ({ permission: p })),
      },
    },
    include: {
      permissions: { select: { permission: true } },
      _count: { select: { users: true } },
    },
  });

  return {
    id: role.id,
    name: role.name,
    code: role.code,
    description: role.description,
    isSystem: role.isSystem,
    isActive: role.isActive,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
    permissions: role.permissions.map((p) => p.permission),
    userCount: role._count.users,
  };
}

export async function updateRole(
  id: string,
  data: {
    name?: string;
    description?: string | null;
    permissions?: string[];
    isActive?: boolean;
  }
) {
  const existing = await prisma.role.findUnique({ where: { id } });
  if (!existing) {
    const error: any = new Error("Role not found.");
    error.statusCode = 404;
    throw error;
  }

  const updateData: any = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.isActive !== undefined) updateData.isActive = data.isActive;

  if (data.permissions) {
    await prisma.rolePermission.deleteMany({ where: { roleId: id } });
    await prisma.rolePermission.createMany({
      data: data.permissions.map((p) => ({ roleId: id, permission: p })),
    });
  }

  const role = await prisma.role.update({
    where: { id },
    data: updateData,
    include: {
      permissions: { select: { permission: true } },
      _count: { select: { users: true } },
    },
  });

  return {
    id: role.id,
    name: role.name,
    code: role.code,
    description: role.description,
    isSystem: role.isSystem,
    isActive: role.isActive,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
    permissions: role.permissions.map((p) => p.permission),
    userCount: role._count.users,
  };
}

export async function deleteRole(id: string) {
  const role = await prisma.role.findUnique({
    where: { id },
    include: { _count: { select: { users: true } } },
  });
  if (!role) {
    const error: any = new Error("Role not found.");
    error.statusCode = 404;
    throw error;
  }
  if (role._count.users > 0) {
    const error: any = new Error(
      `This role is assigned to ${role._count.users} user(s). Reassign them to a different role first.`
    );
    error.statusCode = 409;
    throw error;
  }

  await prisma.role.delete({ where: { id } });
}

