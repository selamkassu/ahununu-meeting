import { api } from "./client";
import type { DashboardResponse } from "../types";

export const dashboardApi = {
  getStats: () => api.get<DashboardResponse>("/dashboard/stats"),
};
