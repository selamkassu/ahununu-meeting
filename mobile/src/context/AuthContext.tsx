import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as LocalAuthentication from "expo-local-authentication";
import { useQueryClient } from "@tanstack/react-query";
import { authApi } from "../api/auth.api";
import {
  setRuntimeApiBaseUrl,
  setToken,
  setUnauthorizedHandler,
} from "../api/client";
import {
  getApiOverrideUrl,
  getBiometricEnabled,
  hydrateToken,
  setBiometricEnabled as persistBiometricEnabled,
} from "../lib/storage";
import type { User } from "../types";
import { checkPermission, getUserPermissions } from "../utils/permissions";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  error: string | null;
  biometricEnabled: boolean;
  biometricAvailable: boolean;
  biometricLocked: boolean;
  unlockWithBiometrics: () => Promise<boolean>;
  toggleBiometric: (enabled: boolean) => Promise<boolean>;
  login: (email: string, password: string) => Promise<User>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    departmentId?: string;
    jobTitle?: string;
  }) => Promise<{ isPending?: boolean; message?: string; user?: User }>;
  loginWithGoogle: (
    credential: string,
    mode?: "signin" | "signup" | "auto",
    meta?: { departmentId?: string; jobTitle?: string }
  ) => Promise<{
    isNewUser: boolean;
    isPending?: boolean;
    message?: string;
    user?: User;
  }>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
  refreshUser: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (...permissions: string[]) => boolean;
  googleClientId: string;
  isGoogleConfigured: boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLocked, setBiometricLocked] = useState(false);

  const [googleClientId, setGoogleClientId] = useState<string>(
    (process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "").trim()
  );
  const [isGoogleConfigured, setIsGoogleConfigured] = useState<boolean>(
    Boolean((process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "").trim())
  );

  const logout = useCallback(async () => {
    await setToken(null);
    setUser(null);
    setBiometricLocked(false);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout().catch(() => {});
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const loadMe = useCallback(async () => {
    const token = await hydrateToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await authApi.getMe({ timeoutMs: 5_000 });
      setUser(me);
    } catch {
      await setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const override = await getApiOverrideUrl();
        if (override) setRuntimeApiBaseUrl(override);

        const [hasHw, isEnrolled, bioFlag, token] = await Promise.all([
          LocalAuthentication.hasHardwareAsync().catch(() => false),
          LocalAuthentication.isEnrolledAsync().catch(() => false),
          getBiometricEnabled(),
          hydrateToken(),
        ]);

        const available = hasHw && isEnrolled;
        if (mounted) {
          setBiometricAvailable(available);
          setBiometricEnabledState(available && bioFlag);
          if (token && available && bioFlag) {
            setBiometricLocked(true);
          }
        }
      } catch {
        // ignore hardware errors
      }

      await loadMe();

      authApi
        .getGoogleConfig({ timeoutMs: 5_000 })
        .then((cfg) => {
          if (mounted && cfg?.clientId) {
            setGoogleClientId(cfg.clientId);
            setIsGoogleConfigured(cfg.isConfigured);
          }
        })
        .catch(() => {});
    })();

    return () => {
      mounted = false;
    };
  }, [loadMe]);

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock Ahununu Meeting Portal",
        cancelLabel: "Use Password",
        disableDeviceFallback: false,
      });
      if (result.success) {
        setBiometricLocked(false);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const toggleBiometric = useCallback(
    async (enabled: boolean): Promise<boolean> => {
      if (enabled) {
        const hasHw = await LocalAuthentication.hasHardwareAsync().catch(() => false);
        const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
        if (!hasHw || !enrolled) return false;

        const verify = await LocalAuthentication.authenticateAsync({
          promptMessage: "Verify identity to enable biometric unlock",
          cancelLabel: "Cancel",
        });
        if (!verify.success) return false;
      }
      await persistBiometricEnabled(enabled);
      setBiometricEnabledState(enabled);
      if (!enabled) setBiometricLocked(false);
      return true;
    },
    []
  );

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    setError(null);
    try {
      const isEmail = email.includes("@");
      const res = await authApi.login(
        isEmail ? { email, password } : { username: email, password }
      );
      await setToken(res.token);
      setUser(res.user);
      setBiometricLocked(false);
      return res.user;
    } catch (e: any) {
      setError(e?.message || "Sign-in failed. Check your credentials and try again.");
      throw e;
    }
  }, []);

  const register = useCallback(
    async (data: {
      name: string;
      email: string;
      password: string;
      departmentId?: string;
      jobTitle?: string;
    }) => {
      setError(null);
      try {
        const res = await authApi.register(data);
        if (res.token && res.user) {
          await setToken(res.token);
          setUser(res.user);
          setBiometricLocked(false);
        }
        return { isPending: res.isPending, message: res.message, user: res.user };
      } catch (e: any) {
        setError(e?.message || "Registration failed. Please check your details.");
        throw e;
      }
    },
    []
  );

  const loginWithGoogle = useCallback(
    async (
      credential: string,
      mode: "signin" | "signup" | "auto" = "auto",
      meta?: { departmentId?: string; jobTitle?: string }
    ) => {
      setError(null);
      try {
        const res = await authApi.googleAuth({
          credential,
          mode,
          departmentId: meta?.departmentId,
          jobTitle: meta?.jobTitle,
        });
        if (res.token && res.user) {
          await setToken(res.token);
          setUser(res.user);
          setBiometricLocked(false);
        }
        return {
          isNewUser: res.isNewUser,
          isPending: res.isPending,
          message: res.message,
          user: res.user,
        };
      } catch (e: any) {
        const msg = e?.message || "Google authentication failed. Please try again.";
        setError(msg);
        throw e;
      }
    },
    []
  );

  const permissionSet = useMemo(() => {
    return new Set(getUserPermissions(user));
  }, [user]);

  const hasPermission = useCallback(
    (permission: string) => checkPermission(permissionSet, permission),
    [permissionSet]
  );

  const hasAnyPermission = useCallback(
    (...permissions: string[]) => permissions.some((p) => hasPermission(p)),
    [hasPermission]
  );

  const updateUser = useCallback((updated: User) => {
    setUser((prev) =>
      prev
        ? {
            ...prev,
            ...updated,
            role: updated.role?.permissions ? updated.role : prev.role,
            department:
              updated.department !== undefined ? updated.department : prev.department,
          }
        : updated
    );
  }, []);

  const refreshUser = useCallback(async () => {
    await loadMe();
  }, [loadMe]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        biometricEnabled,
        biometricAvailable,
        biometricLocked,
        unlockWithBiometrics,
        toggleBiometric,
        login,
        register,
        loginWithGoogle,
        logout,
        updateUser,
        refreshUser,
        hasPermission,
        hasAnyPermission,
        googleClientId,
        isGoogleConfigured,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
