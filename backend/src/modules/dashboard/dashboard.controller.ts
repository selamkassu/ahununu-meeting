import { Response } from "express";
import { AuthedRequest } from "../../middleware/auth";
import * as dashboardService from "./dashboard.service";

export async function getDashboardStats(req: AuthedRequest, res: Response) {
  try {
    const data = await dashboardService.getDashboardStats(req);
    res.json(data);
  } catch (error) {
    console.error("Dashboard stats error:", error);
    res.status(500).json({ error: "Failed to load dashboard stats." });
  }
}

