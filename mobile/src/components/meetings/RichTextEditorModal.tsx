import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { COLORS, FONTS, SPACING } from "../../theme/tokens";
import { Button } from "../ui/Button";
import { RichTextEditor } from "./RichTextEditor";
import { normalizeEditorHtml } from "./richTextShared";

/**
 * Full-screen modal wrapper around RichTextEditor for attendee notes or
 * expanded Meeting Summary editing on compact mobile screens.
 */
export function RichTextEditorModal({
  open,
  onClose,
  title,
  initialValue,
  placeholder = "Write meeting minutes...",
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  initialValue: string;
  placeholder?: string;
  onSave: (html: string) => Promise<void> | void;
}) {
  const [html, setHtml] = useState(initialValue || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setHtml(initialValue || "");
    }
  }, [open, initialValue]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(normalizeEditorHtml(html));
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.header}>
            <Pressable
              onPress={onClose}
              disabled={saving}
              hitSlop={8}
              style={styles.closeBtn}
              accessibilityLabel="Close editor"
            >
              <X size={20} color={COLORS.inkSecondary} />
            </Pressable>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Button variant="primary" compact loading={saving} onPress={handleSave}>
              Save
            </Button>
          </View>

          <View style={styles.body}>
            <RichTextEditor
              value={html}
              onChange={setHtml}
              placeholder={placeholder}
              minHeight={320}
              fillHeight
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.canvas },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  closeBtn: { padding: 4 },
  title: {
    flex: 1,
    fontFamily: FONTS.bold,
    fontSize: 16,
    color: COLORS.ink,
  },
  body: {
    flex: 1,
    padding: SPACING.md,
    minHeight: 0,
  },
});
