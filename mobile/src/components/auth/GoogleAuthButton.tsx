import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import Svg, { Path } from "react-native-svg";
import { CheckCircle2, Sparkles } from "lucide-react-native";
import { useAuth } from "../../context/AuthContext";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import type { User } from "../../types";
import { Button } from "../ui/Button";
import { ModalSheet } from "../ui/ModalSheet";

WebBrowser.maybeCompleteAuthSession();

function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
      />
      <Path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </Svg>
  );
}

/**
 * Create a lightweight unsigned JWT payload for local __DEV__ testing when
 * Google Cloud OAuth credentials are not configured yet.
 * Matches backend/src/modules/auth/auth.service.ts jwt.decode fallback.
 */
function buildDevMockJwt(payload: Record<string, unknown>): string {
  const base64Url = (obj: Record<string, unknown>) => {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    const b64 = globalThis.btoa(binary);
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  return `${base64Url({ alg: "none", typ: "JWT" })}.${base64Url(payload)}.`;
}

function isOAuthCryptoAvailable(): boolean {
  if (Platform.OS !== "web") return true;
  return (
    typeof window !== "undefined" &&
    Boolean(window.isSecureContext) &&
    Boolean(window.crypto?.subtle)
  );
}

function GoogleOAuthBridge({
  webClientId,
  androidClientId,
  iosClientId,
  mode,
  departmentId,
  jobTitle,
  loginWithGoogle,
  onSuccess,
  onError,
  onLoadingChange,
  onReady,
}: {
  webClientId: string;
  androidClientId: string;
  iosClientId: string;
  mode: "signin" | "signup";
  departmentId?: string;
  jobTitle?: string;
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
  onSuccess?: (
    isNewUser: boolean,
    isPending?: boolean,
    message?: string,
    user?: User
  ) => void;
  onError?: (errorMessage: string) => void;
  onLoadingChange: (loading: boolean) => void;
  onReady: (promptFn: (() => Promise<unknown>) | null) => void;
}) {
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: webClientId || undefined,
    androidClientId: androidClientId || undefined,
    iosClientId: iosClientId || undefined,
  });

  useEffect(() => {
    onReady(request ? () => promptAsync() : null);
    return () => onReady(null);
  }, [request, promptAsync, onReady]);

  useEffect(() => {
    if (!response) return;
    if (response.type === "success") {
      const idToken = response.params?.id_token || response.authentication?.idToken;
      if (!idToken) {
        onError?.("Failed to obtain Google ID token from OAuth response.");
        return;
      }
      onLoadingChange(true);
      loginWithGoogle(idToken, mode, { departmentId, jobTitle })
        .then((res) => {
          onSuccess?.(res.isNewUser, res.isPending, res.message, res.user);
        })
        .catch((err: any) => {
          onError?.(err?.message || "Google authentication failed.");
        })
        .finally(() => onLoadingChange(false));
    } else if (response.type === "error") {
      onError?.(response.error?.message || "Google sign-in was interrupted.");
    }
  }, [
    response,
    mode,
    departmentId,
    jobTitle,
    loginWithGoogle,
    onSuccess,
    onError,
    onLoadingChange,
  ]);

  return null;
}

export function GoogleAuthButton({
  mode,
  departmentId,
  jobTitle,
  appearance = "default",
  label,
  onSuccess,
  onError,
}: {
  mode: "signin" | "signup";
  departmentId?: string;
  jobTitle?: string;
  appearance?: "default" | "loginSheet";
  label?: string;
  onSuccess?: (
    isNewUser: boolean,
    isPending?: boolean,
    message?: string,
    user?: User
  ) => void;
  onError?: (errorMessage: string) => void;
}) {
  const { loginWithGoogle, googleClientId, isGoogleConfigured } = useAuth();
  const [loading, setLoading] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [oauthReady, setOauthReady] = useState(false);
  const promptRef = useRef<(() => Promise<unknown>) | null>(null);

  const webClientId = (process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || googleClientId || "").trim();
  const androidClientId = (process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || "").trim();
  const iosClientId = (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || "").trim();

  const isConfiguredClientId = (id: string) =>
    Boolean(id && id.length > 10 && !id.includes("your-google"));

  const hasValidClient =
    Platform.OS === "android"
      ? isConfiguredClientId(androidClientId)
      : Platform.OS === "ios"
      ? isConfiguredClientId(iosClientId)
      : Boolean((isGoogleConfigured || Boolean(process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID)) && isConfiguredClientId(webClientId));
  const cryptoAvailable = isOAuthCryptoAvailable();
  const canUseLiveOAuth = hasValidClient && cryptoAvailable;

  const handleBridgeReady = useCallback((fn: (() => Promise<unknown>) | null) => {
    promptRef.current = fn;
    setOauthReady(Boolean(fn));
  }, []);

  const handlePress = async () => {
    if (!canUseLiveOAuth || !oauthReady || !promptRef.current) {
      setSetupOpen(true);
      return;
    }
    setLoading(true);
    try {
      await promptRef.current();
    } catch (err: any) {
      onError?.(err?.message || "Could not open Google authentication.");
    } finally {
      setLoading(false);
    }
  };

  const handleDevDemo = async (demoEmail: string, demoName: string) => {
    setLoading(true);
    try {
      const token = buildDevMockJwt({
        sub: `google_dev_${demoEmail.replace(/[^a-zA-Z0-9]/g, "_")}`,
        email: demoEmail,
        name: demoName,
        email_verified: true,
      });
      const res = await loginWithGoogle(token, mode, { departmentId, jobTitle });
      setSetupOpen(false);
      onSuccess?.(res.isNewUser, res.isPending, res.message, res.user);
    } catch (err: any) {
      setSetupOpen(false);
      onError?.(err?.message || "Developer Google auth failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {canUseLiveOAuth ? (
        <GoogleOAuthBridge
          webClientId={webClientId}
          androidClientId={androidClientId}
          iosClientId={iosClientId}
          mode={mode}
          departmentId={departmentId}
          jobTitle={jobTitle}
          loginWithGoogle={loginWithGoogle}
          onSuccess={onSuccess}
          onError={onError}
          onLoadingChange={setLoading}
          onReady={handleBridgeReady}
        />
      ) : null}

      {appearance === "loginSheet" ? (
        <Pressable
          onPress={handlePress}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel={
            label || (mode === "signup" ? "Sign up with Google" : "Continue with Google")
          }
          style={({ pressed }) => [
            styles.sheetBtn,
            loading && styles.sheetBtnDisabled,
            pressed && !loading && styles.sheetBtnPressed,
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={COLORS.brand} />
          ) : (
            <GoogleLogo size={18} />
          )}
          <Text style={styles.sheetBtnText} numberOfLines={1}>
            {loading
              ? "Authenticating with Google..."
              : label || (mode === "signup" ? "Sign up with Google" : "Continue with Google")}
          </Text>
        </Pressable>
      ) : (
        <Button
          variant="secondary"
          fullWidth
          loading={loading}
          onPress={handlePress}
          icon={<GoogleLogo size={18} />}
        >
          {loading
            ? "Authenticating with Google..."
            : label || (mode === "signup" ? "Sign up with Google" : "Sign in with Google")}
        </Button>
      )}

      <ModalSheet
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        title="Google OAuth Setup"
        subtitle={
          !cryptoAvailable
            ? "Open via localhost or HTTPS for live Google OAuth"
            : "Configure EXPO_PUBLIC_GOOGLE_CLIENT_ID or test locally"
        }
      >
        <View style={styles.infoBox}>
          <GoogleLogo size={20} />
          <View style={styles.infoTextCol}>
            <Text style={styles.infoTitle}>
              {!cryptoAvailable
                ? "Secure Origin Required for Web OAuth"
                : Platform.OS === "android"
                ? "Android Google Client ID Not Configured"
                : "Google Client ID Not Configured"}
            </Text>
            <Text style={styles.infoBody}>
              {!cryptoAvailable
                ? "Browsers restrict WebCrypto (needed for PKCE OAuth) on non-localhost HTTP addresses. Open http://localhost:8081 or use developer testing below."
                : Platform.OS === "android"
                ? "Set EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID in .env and eas.json (with custom URI scheme enabled in Google Cloud Console) to enable Google sign-in on Android."
                : "Add EXPO_PUBLIC_GOOGLE_CLIENT_ID (or backend GOOGLE_CLIENT_ID) to enable live Google OAuth sign-in."}
            </Text>
          </View>
        </View>

        {__DEV__ ? (
          <View style={styles.devBox}>
            <View style={styles.devHeader}>
              <Sparkles size={16} color={COLORS.successText} />
              <Text style={styles.devTitle}>Developer Testing Mode</Text>
            </View>
            <Text style={styles.devDesc}>
              Test the backend Google OAuth workflow immediately without Google Cloud credentials:
            </Text>
            <Pressable
              onPress={() =>
                handleDevDemo("dawit.bekele@ahununulogistics.com", "Dawit Bekele (Admin)")
              }
              style={styles.devBtnOutline}
            >
              <CheckCircle2 size={15} color={COLORS.success} />
              <Text style={styles.devBtnOutlineText}>Sign in as Dawit Bekele</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                handleDevDemo(
                  `google.user.${Date.now().toString().slice(-4)}@ahununulogistics.com`,
                  "New Google Member"
                )
              }
              style={styles.devBtnPrimary}
            >
              <Sparkles size={15} color={COLORS.white} />
              <Text style={styles.devBtnPrimaryText}>Sign up as New Pending User</Text>
            </Pressable>
          </View>
        ) : null}

        <Button variant="secondary" fullWidth onPress={() => setSetupOpen(false)}>
          Close
        </Button>
      </ModalSheet>
    </>
  );
}

const styles = StyleSheet.create({
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: RADII.lg,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: "rgba(11, 122, 107, 0.25)",
    padding: SPACING.md,
  },
  infoTextCol: {
    flex: 1,
    gap: 4,
  },
  infoTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  infoBody: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: COLORS.inkBody,
    lineHeight: 18,
  },
  devBox: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    backgroundColor: COLORS.successBg,
    padding: SPACING.md,
    gap: 10,
  },
  devHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  devTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    color: COLORS.successText,
  },
  devDesc: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.successText,
    lineHeight: 17,
  },
  devBtnOutline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: RADII.md,
    paddingVertical: 10,
  },
  devBtnOutlineText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.successText,
  },
  devBtnPrimary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.success,
    borderRadius: RADII.md,
    paddingVertical: 10,
  },
  devBtnPrimaryText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: COLORS.white,
  },
  sheetBtn: {
    width: "100%",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#BFC7C3",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sheetBtnPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  sheetBtnDisabled: {
    opacity: 0.55,
  },
  sheetBtnText: {
    fontFamily: FONTS.medium,
    fontSize: 14.5,
    color: "#131D1B",
  },
});
