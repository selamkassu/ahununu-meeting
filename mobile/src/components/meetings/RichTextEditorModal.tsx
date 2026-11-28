import React, { useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Bold,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Underline,
  Undo2,
  X,
} from "lucide-react-native";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { Button } from "../ui/Button";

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
  const webRef = useRef<WebView<{}> | null>(null);
  const [html, setHtml] = useState(initialValue || "");
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (open) {
      setHtml(initialValue || "");
    }
  }, [open, initialValue]);

  const editorHtml = useMemo(() => {
    const safeInitial = JSON.stringify(initialValue || "");
    const safePlaceholder = JSON.stringify(placeholder);
    return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    height: 100%;
    font-family: -apple-system, Roboto, sans-serif;
    font-size: 15px;
    color: #16202A;
    background: #FFFFFF;
  }
  #editor {
    min-height: 100%;
    padding: 14px 16px;
    outline: none;
    line-height: 1.6;
  }
  #editor:empty:before {
    content: attr(data-placeholder);
    color: #98A5B3;
  }
  h2 { font-size: 18px; margin: 10px 0 4px; color: #16202A; }
  blockquote {
    border-left: 3px solid #0B7A6B;
    padding-left: 10px;
    margin: 8px 0;
    color: #5B6B7A;
    font-style: italic;
  }
  ul, ol { padding-left: 22px; }
</style>
</head>
<body>
  <div id="editor" contenteditable="true" data-placeholder=${safePlaceholder}></div>
  <script>
    var ed = document.getElementById('editor');
    ed.innerHTML = ${safeInitial};
    function notify() {
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(ed.innerHTML);
    }
    ed.addEventListener('input', notify);
    window.execEditorCmd = function(cmd, val) {
      ed.focus();
      document.execCommand(cmd, false, val || null);
      notify();
    };
  </script>
</body>
</html>`;
  }, [initialValue, placeholder]);

  const exec = (cmd: string, val?: string) => {
    const js = `window.execEditorCmd(${JSON.stringify(cmd)}, ${JSON.stringify(val || null)}); true;`;
    webRef.current?.injectJavaScript(js);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(html);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const tools = [
    { label: "Bold", Icon: Bold, onPress: () => exec("bold") },
    { label: "Italic", Icon: Italic, onPress: () => exec("italic") },
    { label: "Underline", Icon: Underline, onPress: () => exec("underline") },
    { label: "Heading", Icon: Heading2, onPress: () => exec("formatBlock", "H2") },
    { label: "Bullets", Icon: List, onPress: () => exec("insertUnorderedList") },
    { label: "Numbers", Icon: ListOrdered, onPress: () => exec("insertOrderedList") },
    { label: "Quote", Icon: Quote, onPress: () => exec("formatBlock", "BLOCKQUOTE") },
    { label: "Undo", Icon: Undo2, onPress: () => exec("undo") },
    { label: "Redo", Icon: Redo2, onPress: () => exec("redo") },
  ];

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Header */}
          <View style={styles.header}>
            <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
              <X size={20} color={COLORS.inkSecondary} />
            </Pressable>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Button variant="primary" compact loading={saving} onPress={handleSave}>
              Save
            </Button>
          </View>

          {Platform.OS !== "web" ? (
            <View style={styles.toolbarWrap}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.toolbarContent}
              >
                {tools.map(({ label, Icon, onPress }) => (
                  <Pressable
                    key={label}
                    onPress={onPress}
                    style={styles.toolBtn}
                    accessibilityLabel={label}
                  >
                    <Icon size={17} color={COLORS.inkSecondary} />
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* HTML Editor (native WebView) or plain/HTML editor fallback (web) */}
          <View style={styles.editorWrap}>
            {Platform.OS === "web" ? (
              <TextInput
                value={html}
                onChangeText={setHtml}
                multiline
                textAlignVertical="top"
                placeholder={placeholder}
                placeholderTextColor={COLORS.inkSubtle}
                style={styles.webEditorInput}
              />
            ) : (
              <WebView<{}>
                ref={webRef}
                originWhitelist={["*"]}
                source={{ html: editorHtml }}
                onMessage={(e: WebViewMessageEvent) => setHtml(e.nativeEvent.data)}
                hideKeyboardAccessoryView
                keyboardDisplayRequiresUserAction={false}
                style={styles.flex}
              />
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.surface },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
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
  toolbarWrap: {
    backgroundColor: COLORS.canvas,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  toolbarContent: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    gap: 8,
  },
  toolBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  editorWrap: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  webEditorInput: {
    flex: 1,
    padding: SPACING.lg,
    fontFamily: FONTS.regular,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.ink,
  },
});
