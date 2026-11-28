import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";

export type ToastType = "success" | "error" | "info";

interface ToastState {
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const insets = useSafeAreaInsets();
  const [opacity] = useState(() => new Animated.Value(0));

  const hide = useCallback(() => {
    Animated.timing(opacity, {
      toValue: 0,
      duration: 180,
      useNativeDriver: Platform.OS !== "web",
    }).start(() => setToast(null));
  }, [opacity]);

  const showToast = useCallback(
    (message: string, type: ToastType = "success") => {
      setToast({ message, type });
      opacity.setValue(0);
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: Platform.OS !== "web",
      }).start();
    },
    [opacity]
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hide, 3600);
    return () => clearTimeout(timer);
  }, [toast, hide]);

  const palette =
    toast?.type === "error"
      ? { bg: COLORS.dangerBg, border: COLORS.dangerBorder, text: COLORS.dangerText, Icon: AlertCircle, iconColor: COLORS.danger }
      : toast?.type === "info"
        ? { bg: COLORS.infoBg, border: COLORS.infoBorder, text: COLORS.infoText, Icon: Info, iconColor: COLORS.info }
        : { bg: COLORS.successBg, border: COLORS.successBorder, text: COLORS.successText, Icon: CheckCircle2, iconColor: COLORS.success };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="box-none"
          style={[styles.wrap, { top: Math.max(insets.top + 8, 16), opacity }]}
        >
          <View
            style={[
              styles.toast,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <palette.Icon size={17} color={palette.iconColor} />
            <Text style={[styles.message, { color: palette.text }]} numberOfLines={3}>
              {toast.message}
            </Text>
            <Pressable onPress={hide} hitSlop={8}>
              <X size={15} color={palette.text} />
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: SPACING.lg,
    right: SPACING.lg,
    zIndex: 9999,
    alignItems: "center",
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    width: "100%",
    maxWidth: 460,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 6,
  },
  message: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 13,
    lineHeight: 18,
  },
});
