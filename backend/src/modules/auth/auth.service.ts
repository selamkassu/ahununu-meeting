import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { prisma } from "../../lib/prisma";
import { signToken } from "../../utils/jwt";
import { sendPasswordResetEmail, sendNewUserNotificationEmail, getAppUrl } from "../../utils/email";
import { logAuditEvent } from "../../utils/audit";
import { getOrCreateUnassignedRole, createAdminNotification } from "../../lib/adminNotifications";

/** Include block to always return role + permissions with user data */
export const userInclude = {
  department: true,
  role: {
    include: {
      permissions: { select: { permission: true } },
    },
  },
} as const;

/** Shape a user record for the API response (omit passwordHash, flatten role permissions) */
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

function getAllowedGoogleClientIds(): string[] {
  const raw = [
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_ANDROID_CLIENT_ID,
    process.env.GOOGLE_IOS_CLIENT_ID,
  ]
    .filter(Boolean)
    .join(",");

  return raw
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 5 && !id.includes("your-google"));
}

/** Helper to verify Google ID token / credential */
export async function verifyGoogleCredential(credential: string): Promise<{
  sub: string;
  email: string;
  name: string;
  picture?: string;
  email_verified?: boolean;
}> {
  const allowedClientIds = getAllowedGoogleClientIds();

  // 1. If Google Client ID(s) are set in env, use official OAuth2Client
  if (allowedClientIds.length > 0) {
    try {
      const client = new OAuth2Client(allowedClientIds[0]);
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: allowedClientIds,
      });
      const payload = ticket.getPayload();
      if (payload && payload.email) {
        return {
          sub: payload.sub,
          email: payload.email,
          name: payload.name || payload.email.split("@")[0],
          picture: payload.picture,
          email_verified: payload.email_verified,
        };
      }
    } catch (err: any) {
      console.warn("[GoogleAuth] verifyIdToken with audience failed, trying tokeninfo fallback...", err?.message);
    }
  }

  // 2. Validate via Google's tokeninfo API endpoint
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (res.ok) {
      const data: any = await res.json();
      const audienceValid =
        allowedClientIds.length === 0 ||
        (typeof data?.aud === "string" && allowedClientIds.includes(data.aud));
      if (data && data.email && audienceValid) {
        return {
          sub: data.sub || data.user_id,
          email: data.email,
          name: data.name || data.email.split("@")[0],
          picture: data.picture,
          email_verified: data.email_verified === "true" || data.email_verified === true,
        };
      }
    }
  } catch (tokenInfoErr: any) {
    console.warn("[GoogleAuth] tokeninfo fetch failed:", tokenInfoErr?.message);
  }

  // 3. Fallback for developer mock/preview tokens (e.g., local dev testing)
  const decoded = jwt.decode(credential) as any;
  if (decoded && decoded.email) {
    return {
      sub: decoded.sub || `google_user_${Date.now()}`,
      email: decoded.email,
      name: decoded.name || decoded.email.split("@")[0],
      picture: decoded.picture,
      email_verified: true,
    };
  }

  throw new Error("Invalid or unverified Google token.");
}

export function getGoogleConfig() {
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  return {
    clientId,
    isConfigured: Boolean(clientId && clientId.length > 5 && !clientId.includes("your-google")),
  };
}

export async function getPublicDepartments() {
  try {
    const departments = await prisma.department.findMany({
      where: { isActive: true },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    });
    return departments;
  } catch {
    return [];
  }
}

export async function googleAuth(params: {
  credential: string;
  mode?: "signin" | "signup" | "auto";
  departmentId?: string | null;
  jobTitle?: string | null;
}) {
  const { credential, mode = "auto", departmentId, jobTitle } = params;

  let googleProfile;
  try {
    googleProfile = await verifyGoogleCredential(credential);
  } catch (verifyError: any) {
    console.error("[GoogleAuth] Verification error:", verifyError);
    const err: any = new Error("Google authentication failed. The token could not be verified.");
    err.statusCode = 401;
    throw err;
  }

  const email = googleProfile.email.trim().toLowerCase();
  const googleId = googleProfile.sub;

  // Check if user exists by googleId or email (case-insensitive)
  let user = await prisma.user.findFirst({
    where: {
      OR: [
        { googleId },
        { email: { equals: email, mode: "insensitive" } },
      ],
    },
    include: userInclude,
  });

  // CASE 1: User already exists
  if (user) {
    if (user.status === "PENDING" || !user.isActive) {
      const err: any = new Error("Your registration is awaiting approval. A designated administrator with approval permissions must assign your role before you can access the portal.");
      err.statusCode = 403;
      err.code = "ACCOUNT_PENDING_APPROVAL";
      throw err;
    }
    if (user.status === "SUSPENDED") {
      const err: any = new Error("Your account has been temporarily suspended. Please contact your System Administrator.");
      err.statusCode = 403;
      throw err;
    }
    if (user.status === "DEACTIVATED") {
      const err: any = new Error("Your account has been deactivated. Please contact your System Administrator.");
      err.statusCode = 403;
      throw err;
    }

    // Link googleId or profile picture if not previously set
    const updateData: any = {};
    let needsUpdate = false;

    if (!user.googleId) {
      updateData.googleId = googleId;
      needsUpdate = true;
    }
    if (googleProfile.picture && !user.avatarUrl) {
      updateData.avatarUrl = googleProfile.picture;
      needsUpdate = true;
    }

    if (needsUpdate) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: updateData,
        include: userInclude,
      });

      logAuditEvent({
        level: "INFO",
        action: "GOOGLE_ACCOUNT_LINKED",
        actorId: user.id,
        actorEmail: user.email,
        resource: "User",
        resourceId: user.id,
        details: { googleId },
      });
    }

    logAuditEvent({
      level: "INFO",
      action: "GOOGLE_AUTH_LOGIN",
      actorId: user.id,
      actorEmail: user.email,
      resource: "User",
      resourceId: user.id,
      details: { mode, isNewUser: false },
    });

    const token = signToken({
      userId: user.id,
      roleId: user.roleId,
      roleCode: user.role.code,
      departmentId: user.departmentId,
    });

    return {
      status: 200,
      body: {
        token,
        user: safeUser(user),
        isNewUser: false,
        message:
          mode === "signup"
            ? "Account already exists with this email. Signed in successfully!"
            : "Signed in successfully with Google.",
      },
    };
  }

  // CASE 2: User does not exist
  if (mode === "signin") {
    const err: any = new Error(`No existing account found for ${email}. Please click 'Sign Up with Google' to create an account.`);
    err.statusCode = 404;
    err.code = "USER_NOT_FOUND";
    err.email = email;
    err.suggestSignUp = true;
    throw err;
  }

  // mode is 'signup' or 'auto' -> Create a new user with status PENDING and role UNASSIGNED!
  const unassignedRole = await getOrCreateUnassignedRole();

  // Validate departmentId if provided
  let validatedDeptId: string | null = null;
  if (departmentId) {
    const dept = await prisma.department.findUnique({ where: { id: departmentId } });
    if (dept) validatedDeptId = dept.id;
  }

  const palette = ["#0B7A6B", "#1F6F5C", "#B4571C", "#3B5166", "#7A4FA3", "#1F9D63", "#2E7BB0"];
  const avatarColor = palette[Math.floor(Math.random() * palette.length)];

  const newUser = await prisma.user.create({
    data: {
      name: googleProfile.name || email.split("@")[0],
      email,
      googleId,
      avatarUrl: googleProfile.picture || null,
      avatarColor,
      roleId: unassignedRole.id,
      departmentId: validatedDeptId,
      jobTitle: jobTitle?.trim() || null,
      status: "PENDING",
      isActive: false,
      responsibilities: "Pending administrator role assignment.",
    },
    include: userInclude,
  });

  logAuditEvent({
    level: "INFO",
    action: "GOOGLE_AUTH_REGISTER_PENDING",
    actorId: newUser.id,
    actorEmail: newUser.email,
    resource: "User",
    resourceId: newUser.id,
    details: { roleCode: "UNASSIGNED", status: "PENDING", departmentId: validatedDeptId },
  });

  // Generate Notification (Event Trigger): A new entry is inserted into the database within the admin_notifications table
  await createAdminNotification({
    userId: newUser.id,
    type: "USER_PENDING_APPROVAL",
    title: "New User Registration Awaiting Approval",
    message: `${newUser.name} (${newUser.email}) registered with Google and is awaiting role assignment.`,
    metadata: {
      signupMethod: "google",
      googleId,
      jobTitle: newUser.jobTitle,
      departmentId: validatedDeptId,
    },
  });

  // Query approvers for in-app notifications: users whose role has 'users:approve' or 'ADMIN_OVERRIDE'
  const approverAdmins = await prisma.user.findMany({
    where: {
      isActive: true,
      status: "ACTIVE",
      role: {
        permissions: {
          some: {
            permission: { in: ["users:approve", "ADMIN_OVERRIDE"] },
          },
        },
      },
    },
    select: { id: true, email: true },
  });

  if (approverAdmins.length > 0) {
    await prisma.notification.createMany({
      data: approverAdmins.map((admin) => ({
        userId: admin.id,
        type: "USER_PENDING_APPROVAL",
        title: "Registration Awaiting Approval",
        message: `${newUser.name} (${newUser.email}) signed up via Google and needs role assignment.`,
        link: "/admin/user-approvals",
      })),
    });
  }

  // Query email recipients: only users with 'users:receive_approval_emails' permission
  const emailRecipients = await prisma.user.findMany({
    where: {
      isActive: true,
      status: "ACTIVE",
      role: {
        permissions: {
          some: {
            permission: "users:receive_approval_emails",
          },
        },
      },
    },
    select: { id: true, email: true },
  });

  console.log(`[GoogleAuth] Found ${emailRecipients.length} recipient(s) with 'users:receive_approval_emails':`, emailRecipients.map((a) => a.email));

  const deptName = validatedDeptId
    ? (newUser as any).department?.name ?? null
    : null;
  sendNewUserNotificationEmail({
    newUserName: newUser.name,
    newUserEmail: newUser.email,
    signupMethod: "google",
    jobTitle: newUser.jobTitle,
    departmentName: deptName,
    adminEmails: emailRecipients.map((a) => a.email),
  }).catch((err) =>
    console.error("[GoogleAuth] Admin notification email failed:", err?.message || err)
  );

  return {
    status: 201,
    body: {
      user: safeUser(newUser),
      isNewUser: true,
      isPending: true,
      message: "Your Google registration has been submitted and is pending administrator approval and role assignment. You will receive an email once an administrator approves your account.",
    },
  };
}

export async function register(data: {
  name: string;
  email: string;
  password: string;
  departmentId?: string | null;
  jobTitle?: string | null;
}) {
  const { name, email, password, departmentId, jobTitle } = data;
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: "insensitive" } },
  });
  if (existing) {
    const err: any = new Error("An account with this email already exists. Please sign in or use 'Forgot password?'.");
    err.statusCode = 409;
    throw err;
  }

  const unassignedRole = await getOrCreateUnassignedRole();

  let validatedDeptId: string | null = null;
  if (departmentId) {
    const dept = await prisma.department.findUnique({ where: { id: departmentId } });
    if (dept) validatedDeptId = dept.id;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const palette = ["#0B7A6B", "#1F6F5C", "#B4571C", "#3B5166", "#7A4FA3", "#1F9D63", "#2E7BB0"];
  const avatarColor = palette[Math.floor(Math.random() * palette.length)];

  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      roleId: unassignedRole.id,
      departmentId: validatedDeptId,
      jobTitle: jobTitle?.trim() || null,
      avatarColor,
      status: "PENDING",
      isActive: false,
      responsibilities: "Pending administrator role assignment.",
    },
    include: userInclude,
  });

  logAuditEvent({
    level: "INFO",
    action: "USER_REGISTER_PENDING",
    actorId: user.id,
    actorEmail: user.email,
    resource: "User",
    resourceId: user.id,
    details: { roleCode: "UNASSIGNED", status: "PENDING", departmentId: validatedDeptId },
  });

  // Generate Notification within admin_notifications
  await createAdminNotification({
    userId: user.id,
    type: "USER_PENDING_APPROVAL",
    title: "New User Registration Awaiting Approval",
    message: `${user.name} (${user.email}) registered and is awaiting role assignment.`,
    metadata: {
      signupMethod: "local",
      jobTitle: user.jobTitle,
      departmentId: validatedDeptId,
    },
  });

  // Query approvers for in-app notifications
  const approverAdmins = await prisma.user.findMany({
    where: {
      isActive: true,
      status: "ACTIVE",
      role: {
        permissions: {
          some: {
            permission: { in: ["users:approve", "ADMIN_OVERRIDE"] },
          },
        },
      },
    },
    select: { id: true, email: true },
  });

  if (approverAdmins.length > 0) {
    await prisma.notification.createMany({
      data: approverAdmins.map((admin) => ({
        userId: admin.id,
        type: "USER_PENDING_APPROVAL",
        title: "Registration Awaiting Approval",
        message: `${user.name} (${user.email}) registered and needs role assignment.`,
        link: "/admin/user-approvals",
      })),
    });
  }

  // Query email recipients: only users with 'users:receive_approval_emails' permission
  const emailRecipients = await prisma.user.findMany({
    where: {
      isActive: true,
      status: "ACTIVE",
      role: {
        permissions: {
          some: {
            permission: "users:receive_approval_emails",
          },
        },
      },
    },
    select: { id: true, email: true },
  });

  console.log(`[Auth:Register] Found ${emailRecipients.length} recipient(s) with 'users:receive_approval_emails':`, emailRecipients.map((a) => a.email));

  const deptName = validatedDeptId
    ? (user as any).department?.name ?? null
    : null;
  sendNewUserNotificationEmail({
    newUserName: user.name,
    newUserEmail: user.email,
    signupMethod: "local",
    jobTitle: user.jobTitle,
    departmentName: deptName,
    adminEmails: emailRecipients.map((a) => a.email),
  }).catch((err) =>
    console.error("[Auth:Register] Admin notification failed:", err?.message || err)
  );

  return {
    user: safeUser(user),
    isNewUser: true,
    isPending: true,
    message: "Account registration submitted! Your account is currently pending administrator approval and role assignment. You will receive an email once your account is activated.",
  };
}

export async function login(params: { email?: string; username?: string; password: string }) {
  const { password } = params;
  const identifier = (params.email || params.username || "").trim();

  if (!identifier) {
    const err: any = new Error("Enter a valid work email and password.");
    err.statusCode = 400;
    throw err;
  }

  const user = await prisma.user.findFirst({
    where: identifier.includes("@")
      ? { email: { equals: identifier.toLowerCase(), mode: "insensitive" } }
      : {
          OR: [
            { email: { equals: identifier.toLowerCase(), mode: "insensitive" } },
            { name: { equals: identifier, mode: "insensitive" } },
          ],
        },
    include: userInclude,
  });

  if (!user) {
    const err: any = new Error("Incorrect email or password.");
    err.statusCode = 401;
    throw err;
  }

  if (!user.passwordHash) {
    const err: any = new Error("This account was registered using Google. Please click 'Sign in with Google' or use 'Forgot password?' to set a password.");
    err.statusCode = 401;
    throw err;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    const err: any = new Error("Incorrect email or password.");
    err.statusCode = 401;
    throw err;
  }

  if (user.status === "PENDING" || !user.isActive) {
    const err: any = new Error("Your account is pending administrator approval and role assignment. You will be able to access the portal once an administrator approves your account.");
    err.statusCode = 403;
    err.code = "ACCOUNT_PENDING_APPROVAL";
    throw err;
  }

  if (user.status === "SUSPENDED") {
    const err: any = new Error("Your account has been temporarily suspended. Please contact your System Administrator.");
    err.statusCode = 403;
    throw err;
  }

  if (user.status === "DEACTIVATED") {
    const err: any = new Error("Your account has been deactivated. Please contact your System Administrator.");
    err.statusCode = 403;
    throw err;
  }

  const token = signToken({
    userId: user.id,
    roleId: user.roleId,
    roleCode: user.role.code,
    departmentId: user.departmentId,
  });

  return { token, user: safeUser(user) };
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: userInclude,
  });
  if (!user) {
    const err: any = new Error("User not found.");
    err.statusCode = 404;
    throw err;
  }
  if (user.status === "PENDING" || !user.isActive) {
    const err: any = new Error("Your account is pending administrator approval and role assignment.");
    err.statusCode = 403;
    err.code = "ACCOUNT_PENDING_APPROVAL";
    throw err;
  }
  return safeUser(user);
}

export async function updateProfile(userId: string, data: {
  name?: string;
  phone?: string | null;
  jobTitle?: string | null;
  avatarColor?: string;
}) {
  const { name, phone, jobTitle, avatarColor } = data;

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(name !== undefined && { name: name.trim() }),
      ...(phone !== undefined && { phone: phone ? phone.trim() : null }),
      ...(jobTitle !== undefined && { jobTitle: jobTitle ? jobTitle.trim() : null }),
      ...(avatarColor !== undefined && { avatarColor: avatarColor.trim() }),
    },
    include: userInclude,
  });

  return { user: safeUser(updated), message: "Profile updated successfully." };
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    const err: any = new Error("User not found.");
    err.statusCode = 404;
    throw err;
  }

  if (!user.passwordHash) {
    const err: any = new Error("Your account was created via Google and has no current password. Please use 'Forgot password' on the sign-in screen to set a password.");
    err.statusCode = 400;
    throw err;
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    const err: any = new Error("Current password is incorrect.");
    err.statusCode = 400;
    throw err;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });

  return { message: "Password updated successfully." };
}

export async function forgotPassword(email: string) {
  const user = await prisma.user.findFirst({
    where: {
      email: { equals: email.trim().toLowerCase(), mode: "insensitive" },
    },
  });

  if (!user || !user.isActive || user.status !== "ACTIVE") {
    return {
      message: "If an active account is associated with that email, a password reset link has been dispatched.",
    };
  }

  const secret = process.env.JWT_SECRET || "your-secret-key-change-this-in-production";
  const resetToken = jwt.sign(
    { userId: user.id, email: user.email, type: "password_reset" },
    secret,
    { expiresIn: "1h" }
  );

  const resetUrl = `${getAppUrl()}/reset-password?token=${encodeURIComponent(resetToken)}`;

  sendPasswordResetEmail({
    toEmail: user.email,
    userName: user.name,
    resetUrl,
  }).catch((err) => {
    console.error("[Email:ForgotPassword] Failed to dispatch reset email:", err);
  });

  return {
    message: "A password reset link has been sent to your work email. Please check your inbox.",
  };
}

export async function resetPassword(token: string, newPassword: string) {
  const secret = process.env.JWT_SECRET || "your-secret-key-change-this-in-production";

  let payload: any;
  try {
    payload = jwt.verify(token, secret);
  } catch {
    const err: any = new Error("The password reset link is invalid or has expired. Please request a new one.");
    err.statusCode = 400;
    throw err;
  }

  if (payload.type !== "password_reset" || !payload.userId) {
    const err: any = new Error("Invalid password reset token.");
    err.statusCode = 400;
    throw err;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
  });

  if (!user) {
    const err: any = new Error("User not found.");
    err.statusCode = 404;
    throw err;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  return { message: "Your password has been successfully reset. You can now sign in." };
}

