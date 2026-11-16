import { Request, Response } from "express";
import { z } from "zod";
import { AuthedRequest } from "../../middleware/auth";
import * as authService from "./auth.service";

export const googleAuthSchema = z.object({
  credential: z.string().min(1, "Google credential token is required."),
  mode: z.enum(["signin", "signup", "auto"]).optional().default("auto"),
  departmentId: z.string().optional().nullable(),
  jobTitle: z.string().optional().nullable(),
});

export const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  email: z.string().email("Enter a valid work email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  departmentId: z.string().optional().nullable(),
  jobTitle: z.string().optional().nullable(),
});

export const loginSchema = z.object({
  email: z.string().optional(),
  username: z.string().optional(),
  password: z.string().min(1, "Password is required"),
});

export const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters.").optional(),
  phone: z.string().optional().nullable(),
  jobTitle: z.string().optional().nullable(),
  avatarColor: z.string().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
  newPassword: z.string().min(6, "New password must be at least 6 characters long."),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Enter a valid work email address."),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, "Reset token is required."),
  newPassword: z.string().min(6, "Password must be at least 6 characters long."),
});

export function getGoogleConfig(_req: Request, res: Response) {
  const config = authService.getGoogleConfig();
  res.json(config);
}

export async function getDepartments(_req: Request, res: Response) {
  const departments = await authService.getPublicDepartments();
  res.json(departments);
}

export async function googleAuth(req: Request, res: Response) {
  try {
    const parsed = googleAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid Google authentication request." });
    }

    const result = await authService.googleAuth(parsed.data);
    return res.status(result.status).json(result.body);
  } catch (error: any) {
    if (error.statusCode) {
      const responseBody: any = { error: error.message };
      if (error.code) responseBody.code = error.code;
      if (error.email) responseBody.email = error.email;
      if (error.suggestSignUp) responseBody.suggestSignUp = error.suggestSignUp;
      return res.status(error.statusCode).json(responseBody);
    }
    console.error("[GoogleAuth] Unexpected error:", error);
    return res.status(500).json({ error: "An unexpected error occurred during Google authentication." });
  }
}

export async function register(req: Request, res: Response) {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.errors[0]?.message || "Invalid registration data.",
      });
    }

    const result = await authService.register(parsed.data);
    return res.status(201).json(result);
  } catch (error: any) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    console.error("[Auth:Register] Error:", error);
    return res.status(500).json({ error: "An unexpected error occurred during account creation." });
  }
}

export async function login(req: Request, res: Response) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Enter a valid work email and password." });
    }

    const result = await authService.login(parsed.data);
    return res.json(result);
  } catch (error: any) {
    if (error.statusCode) {
      const responseBody: any = { error: error.message };
      if (error.code) responseBody.code = error.code;
      return res.status(error.statusCode).json(responseBody);
    }
    console.error("Login error:", error);
    return res.status(500).json({ error: "An unexpected error occurred during authentication." });
  }
}

export async function getCurrentUser(req: AuthedRequest, res: Response) {
  try {
    const user = await authService.getCurrentUser(req.user!.userId);
    res.json(user);
  } catch (error: any) {
    if (error.statusCode) {
      const responseBody: any = { error: error.message };
      if (error.code) responseBody.code = error.code;
      return res.status(error.statusCode).json(responseBody);
    }
    res.status(500).json({ error: "Failed to retrieve user profile." });
  }
}

export async function updateProfile(req: AuthedRequest, res: Response) {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0]?.message || "Invalid profile data." });
    }

    const result = await authService.updateProfile(req.user!.userId, parsed.data);
    return res.json(result);
  } catch (error: any) {
    console.error("Profile update error:", error);
    return res.status(error.statusCode || 500).json({ error: error.message || "Failed to update profile." });
  }
}

export async function changePassword(req: AuthedRequest, res: Response) {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0]?.message || "Invalid input." });
    }

    const result = await authService.changePassword(
      req.user!.userId,
      parsed.data.currentPassword,
      parsed.data.newPassword
    );
    return res.json(result);
  } catch (error: any) {
    console.error("Change password error:", error);
    return res.status(error.statusCode || 500).json({ error: error.message || "Failed to change password." });
  }
}

export async function forgotPassword(req: Request, res: Response) {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0]?.message || "Enter a valid work email address." });
    }

    const result = await authService.forgotPassword(parsed.data.email);
    return res.json(result);
  } catch (error: any) {
    console.error("Forgot password error:", error);
    return res.status(500).json({ error: "Failed to process password reset request." });
  }
}

export async function resetPassword(req: Request, res: Response) {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0]?.message || "Invalid input." });
    }

    const result = await authService.resetPassword(parsed.data.token, parsed.data.newPassword);
    return res.json(result);
  } catch (error: any) {
    console.error("Reset password error:", error);
    return res.status(error.statusCode || 500).json({ error: error.message || "Failed to reset password." });
  }
}

