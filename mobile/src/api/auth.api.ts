import { api } from "./client";
import type { DepartmentOption, User } from "../types";

export const authApi = {
  getGoogleConfig: (opts?: { timeoutMs?: number }) =>
    api.get<{ clientId: string; isConfigured: boolean }>("/auth/google/config", opts),

  getPublicDepartments: () =>
    api.get<DepartmentOption[]>("/auth/departments"),

  login: (payload: { email?: string; username?: string; password: string }) =>
    api.post<{ token: string; user: User }>("/auth/login", payload, { skipAuthClear: true }),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    departmentId?: string;
    jobTitle?: string;
  }) =>
    api.post<{
      token?: string;
      user?: User;
      isNewUser?: boolean;
      isPending?: boolean;
      message?: string;
    }>("/auth/register", payload, { skipAuthClear: true }),

  googleAuth: (payload: {
    credential: string;
    mode?: "signin" | "signup" | "auto";
    departmentId?: string;
    jobTitle?: string;
  }) =>
    api.post<{
      token?: string;
      user?: User;
      isNewUser: boolean;
      isPending?: boolean;
      message?: string;
    }>("/auth/google", payload, { skipAuthClear: true }),

  getMe: (opts?: { timeoutMs?: number }) => api.get<User>("/auth/me", opts),

  updateProfile: (payload: {
    name?: string;
    phone?: string | null;
    jobTitle?: string | null;
    avatarColor?: string;
  }) => api.put<{ user: User; message: string }>("/auth/profile", payload),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    api.put<{ message: string }>("/auth/change-password", payload),

  forgotPassword: (email: string) =>
    api.post<{ message: string }>("/auth/forgot-password", { email }),

  resetPassword: (token: string, newPassword: string) =>
    api.post<{ message: string }>("/auth/reset-password", { token, newPassword }),
};
