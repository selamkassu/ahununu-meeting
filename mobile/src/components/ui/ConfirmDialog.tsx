import React, { createContext, useCallback, useContext, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { AlertTriangle, Info, ShieldAlert } from "lucide-react-native";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { Button } from "./Button";

interface AlertOptions {
  title: string;
  message: string;
  tone?: "info" | "warning" | "danger";
  confirmLabel?: string;
  cancelLabel?: string;
}

interface PendingDialog extends AlertOptions {
  isConfirm: boolean;
  resolve: (value: boolean) => void;
}

interface AlertContextValue {
  alert: (opts: AlertOptions) => Promise<void>;
  confirm: (opts: AlertOptions) => Promise<boolean>;
}

const AlertContext = createContext<AlertContextValue | undefined>(undefined);

export function AlertProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<PendingDialog | null>(null);

  const alert = useCallback((opts: AlertOptions) => {
    return new Promise<void>((resolve) => {
      setDialog({
        ...opts,
        isConfirm: false,
        resolve: () => resolve(),
      });
    });
  }, []);

  const confirm = useCallback((opts: AlertOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog({
        ...opts,
        isConfirm: true,
        resolve,
      });
    });
  }, []);

  const close = (result: boolean) => {
    const current = dialog;
    setDialog(null);
    current?.resolve(result);
  };

  const tone = dialog?.tone || "info";
  const Icon =
    tone === "danger" ? ShieldAlert : tone === "warning" ? AlertTriangle : Info;
  const iconColor =
    tone === "danger"
      ? COLORS.danger
      : tone === "warning"
        ? COLORS.warning
        : COLORS.brand;
  const iconBg =
    tone === "danger"
      ? COLORS.dangerBg
      : tone === "warning"
        ? COLORS.warningBg
        : COLORS.brandSoft;

  return (
    <AlertContext.Provider value={{ alert, confirm }}>
      {children}
      <Modal
        visible={!!dialog}
        transparent
        animationType="fade"
        onRequestClose={() => close(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => close(false)}>
          <Pressable style={styles.card} onPress={() => {}}>
            <View style={styles.header}>
              <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
                <Icon size={20} color={iconColor} />
              </View>
              <Text style={styles.title}>{dialog?.title}</Text>
            </View>
            <Text style={styles.message}>{dialog?.message}</Text>
            <View style={styles.actions}>
              {dialog?.isConfirm ? (
                <Button variant="secondary" compact onPress={() => close(false)}>
                  {dialog.cancelLabel || "Cancel"}
                </Button>
              ) : null}
              <Button
                variant={tone === "danger" ? "danger" : "primary"}
                compact
                onPress={() => close(true)}
              >
                {dialog?.confirmLabel || (dialog?.isConfirm ? "Confirm" : "OK")}
              </Button>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </AlertContext.Provider>
  );
}

export function useAlert() {
  const ctx = useContext(AlertContext);
  if (!ctx) throw new Error("useAlert must be used within AlertProvider");
  return ctx;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(22, 32, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.xl,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.ink,
  },
  message: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    color: COLORS.inkBody,
    lineHeight: 20,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: SPACING.sm,
    marginTop: 4,
  },
});
