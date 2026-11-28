import { api } from "./client";
import type { Department, RoleListItem, User, UserStatus } from "../types";

export const adminApi = {
  // Departments
  listDepartments: () => api.get<Department[]>("/departments"),
  getDepartment: (id: string) => api.get<Department>(`/departments/${id}`),
  createDepartment: (payload: {
    name: string;
    code: string;
    description?: string | null;
    headId?: string | null;
  }) => api.post<Department>("/departments", payload),
  updateDepartment: (
    id: string,
    payload: Partial<{
      name: string;
      code: string;
      description: string | null;
      status: "ACTIVE" | "INACTIVE";
      isActive: boolean;
      headId: string | null;
    }>
  ) => api.put<Department>(`/departments/${id}`, payload),
  toggleDepartmentActive: (id: string) =>
    api.patch<Department>(`/departments/${id}/toggle-active`),
  deleteDepartment: (id: string) => api.delete<void>(`/departments/${id}`),

  // Users & Approvals
  listUsers: (params?: { isActive?: boolean; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.isActive !== undefined) query.set("isActive", String(params.isActive));
    if (params?.limit !== undefined) query.set("limit", String(params.limit));
    const qs = query.toString();
    return api.get<User[]>(`/users${qs ? `?${qs}` : ""}`);
  },
  getUser: (id: string) => api.get<User>(`/users/${id}`),
  createUser: (payload: {
    name: string;
    email: string;
    phone?: string | null;
    password: string;
    roleId: string;
    departmentId: string;
    jobTitle?: string | null;
    status?: UserStatus;
    responsibilities?: string | null;
  }) => api.post<User>("/users", payload),
  updateUser: (
    id: string,
    payload: Partial<{
      name: string;
      email: string;
      phone: string | null;
      password: string;
      roleId: string;
      departmentId: string | null;
      jobTitle: string | null;
      status: UserStatus;
      isActive: boolean;
      responsibilities: string | null;
    }>
  ) => api.put<User>(`/users/${id}`, payload),
  updateUserStatus: (id: string, status: UserStatus) =>
    api.patch<User>(`/users/${id}/status`, { status }),
  deleteUser: (id: string) => api.delete<void>(`/users/${id}`),

  getPendingApprovalsCount: () =>
    api.get<{ count: number }>("/users/approvals/count"),
  getPendingApprovals: () => api.get<User[]>("/users/approvals"),
  approveUser: (
    id: string,
    payload: { roleId: string; departmentId?: string | null; jobTitle?: string | null }
  ) => api.post<{ user: User; message?: string }>(`/users/${id}/approve`, payload),
  rejectUser: (id: string, reason?: string) =>
    api.post<{ message?: string }>(`/users/${id}/reject`, reason ? { reason } : {}),

  // Roles
  getPermissionsCatalog: () => api.get<string[]>("/roles/permissions"),
  listRoles: (includeUnassigned = false) =>
    api.get<RoleListItem[]>(`/roles${includeUnassigned ? "?includeUnassigned=true" : ""}`),
  getRole: (id: string) => api.get<RoleListItem>(`/roles/${id}`),
  createRole: (payload: {
    name: string;
    code: string;
    description?: string | null;
    permissions: string[];
  }) => api.post<RoleListItem>("/roles", payload),
  updateRole: (
    id: string,
    payload: Partial<{
      name: string;
      description: string | null;
      permissions: string[];
      isActive: boolean;
    }>
  ) => api.put<RoleListItem>(`/roles/${id}`, payload),
  deleteRole: (id: string) => api.delete<void>(`/roles/${id}`),
};
