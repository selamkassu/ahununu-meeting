import { prisma } from "../../lib/prisma";

export const HEAD_INCLUDE = {
  head: {
    select: { id: true, name: true, email: true, jobTitle: true, avatarColor: true },
  },
  _count: { select: { users: true, meetings: true } },
} as const;

export async function listDepartments() {
  return prisma.department.findMany({
    orderBy: { name: "asc" },
    include: HEAD_INCLUDE,
  });
}

export async function getDepartmentById(id: string) {
  const dept = await prisma.department.findUnique({
    where: { id },
    include: HEAD_INCLUDE,
  });
  if (!dept) {
    const error: any = new Error("Department not found.");
    error.statusCode = 404;
    throw error;
  }
  return dept;
}

export async function createDepartment(payload: {
  name: string;
  code: string;
  description?: string | null;
  status?: string;
  headId?: string | null;
}) {
  const data: any = {
    name: payload.name,
    code: payload.code,
    description: payload.description ?? null,
  };
  if (payload.status) {
    data.isActive = payload.status === "ACTIVE";
  }
  if (payload.headId) {
    data.headId = payload.headId;
  }
  return prisma.department.create({
    data,
    include: HEAD_INCLUDE,
  });
}

export async function updateDepartment(
  id: string,
  payload: {
    name?: string;
    code?: string;
    description?: string | null;
    status?: string;
    isActive?: boolean;
    headId?: string | null;
  },
  hasHeadIdField: boolean
) {
  const updateData: {
    name?: string;
    code?: string;
    description?: string | null;
    isActive?: boolean;
    headId?: string | null;
  } = {};

  if (payload.name !== undefined) updateData.name = payload.name.trim();
  if (payload.code !== undefined) updateData.code = payload.code.trim().toUpperCase();
  if (payload.description !== undefined) updateData.description = payload.description;
  if (payload.status !== undefined) {
    updateData.isActive = payload.status === "ACTIVE";
  } else if (payload.isActive !== undefined) {
    updateData.isActive = payload.isActive;
  }
  if (hasHeadIdField) {
    updateData.headId = payload.headId ?? null;
  }

  return prisma.department.update({
    where: { id },
    data: updateData,
    include: HEAD_INCLUDE,
  });
}

export async function toggleDepartmentActive(id: string) {
  const dept = await prisma.department.findUnique({ where: { id } });
  if (!dept) {
    const error: any = new Error("Department not found.");
    error.statusCode = 404;
    throw error;
  }
  return prisma.department.update({
    where: { id },
    data: { isActive: !dept.isActive },
  });
}

export async function deleteDepartment(id: string) {
  return prisma.department.delete({ where: { id } });
}

