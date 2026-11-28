import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { Eye, EyeOff } from "lucide-react-native";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";

export function Field({
  label,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      {children}
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Input({
  editable = true,
  multiline = false,
  style,
  ...props
}: TextInputProps) {
  return (
    <TextInput
      editable={editable}
      multiline={multiline}
      placeholderTextColor={COLORS.inkSubtle}
      style={[
        styles.input,
        !editable && styles.disabledInput,
        multiline && styles.multilineInput,
        style,
      ]}
      {...props}
    />
  );
}

export function PasswordInput({
  value,
  onChangeText,
  placeholder = "Enter password",
  editable = true,
  autoComplete = "current-password",
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  editable?: boolean;
  autoComplete?: TextInputProps["autoComplete"];
}) {
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.passwordWrap}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.inkSubtle}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={autoComplete}
        editable={editable}
        style={[styles.input, styles.passwordInput, !editable && styles.disabledInput]}
      />
      <Pressable
        onPress={() => setVisible((v) => !v)}
        hitSlop={10}
        accessibilityLabel={visible ? "Hide password" : "Show password"}
        style={styles.eyeButton}
      >
        {visible ? (
          <EyeOff size={18} color={COLORS.inkMuted} />
        ) : (
          <Eye size={18} color={COLORS.inkMuted} />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 5,
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.inkSecondary,
  },
  required: {
    color: COLORS.danger,
  },
  hint: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.inkSubtle,
  },
  error: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: COLORS.danger,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: COLORS.ink,
    minHeight: 44,
  },
  disabledInput: {
    backgroundColor: COLORS.surfaceSubtle,
    color: COLORS.inkMuted,
  },
  multilineInput: {
    minHeight: 92,
    textAlignVertical: "top",
    paddingTop: 10,
  },
  passwordWrap: {
    position: "relative",
    justifyContent: "center",
  },
  passwordInput: {
    paddingRight: 44,
  },
  eyeButton: {
    position: "absolute",
    right: 12,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
});
