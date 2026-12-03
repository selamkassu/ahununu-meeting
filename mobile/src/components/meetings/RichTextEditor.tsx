import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Paperclip,
  Plus,
  Quote,
  Redo2,
  Smile,
  Strikethrough,
  Table as TableIcon,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react-native";
import {
  pickUploadDocument,
  pickUploadImage,
  readPickedFileAsDataUrl,
} from "../../lib/files";
import { COLORS, FONTS, RADII, SPACING } from "../../theme/tokens";
import { Button } from "../ui/Button";
import { Field, Input } from "../ui/FormInput";
import { ModalSheet } from "../ui/ModalSheet";
import { useToast } from "../ui/Toast";
import {
  buildAttachmentChipHtml,
  buildImageHtml,
  buildNativeEditorHtml,
  buildTableHtml,
  DEFAULT_ACTIVE_STATES,
  EMOJI_CATEGORIES,
  ensureWebProseStyles,
  formatLinkHref,
  isEditorHtmlEmpty,
  normalizeEditorHtml,
  type ActiveFormatStates,
} from "./richTextShared";

export interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minHeight?: number;
  disabled?: boolean;
  fillHeight?: boolean;
  onExpandFullscreen?: () => void;
  expanded?: boolean;
}

interface ToolbarItem {
  id: string;
  label: string;
  Icon: React.ComponentType<{ size?: number; color?: string }>;
  active?: boolean;
  onPress: () => void;
}

/**
 * Full WYSIWYG rich text editor matching the web portal's toolbar, active
 * formatting highlights, link/emoji/image/attachment/table workflows, and HTML output.
 */
export function RichTextEditor({
  value,
  onChange,
  placeholder = "Start writing the meeting minutes...",
  minHeight = 220,
  disabled = false,
  fillHeight = false,
  onExpandFullscreen,
  expanded = false,
}: RichTextEditorProps) {
  const { showToast } = useToast();
  const isWeb = Platform.OS === "web";

  const webViewRef = useRef<WebView<{}> | null>(null);
  const webEditorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const lastEmittedRef = useRef<string>(value || "");
  const [nativeHeight, setNativeHeight] = useState(minHeight);

  const [activeStates, setActiveStates] = useState<ActiveFormatStates>(
    DEFAULT_ACTIVE_STATES
  );
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [editingLink, setEditingLink] = useState(false);

  const [emojiModalOpen, setEmojiModalOpen] = useState(false);

  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [mediaBusy, setMediaBusy] = useState(false);

  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableRows, setTableRows] = useState("3");
  const [tableCols, setTableCols] = useState("3");

  useEffect(() => {
    if (isWeb) ensureWebProseStyles();
  }, [isWeb]);

  const nativeDocHtml = useMemo(
    () =>
      buildNativeEditorHtml({
        initialHtml: value || "",
        placeholder,
      }),
    // Only rebuild initial HTML when placeholder changes; external value syncs via injectJavaScript.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placeholder]
  );

  // Sync external prop changes (e.g. Cancel, modal reopen, template switch) without breaking caret.
  useEffect(() => {
    const incoming = value || "";
    if (incoming === lastEmittedRef.current) return;
    lastEmittedRef.current = incoming;

    if (isWeb && webEditorRef.current) {
      if (webEditorRef.current.innerHTML !== incoming) {
        webEditorRef.current.innerHTML = incoming;
      }
      return;
    }

    webViewRef.current?.injectJavaScript(
      `window.setEditorContent && window.setEditorContent(${JSON.stringify(incoming)}); true;`
    );
  }, [value, isWeb]);

  useEffect(() => {
    if (!isWeb) {
      webViewRef.current?.injectJavaScript(
        `window.setEditorEditable && window.setEditorEditable(${!disabled}); true;`
      );
    }
  }, [disabled, isWeb]);

  // --- Web DOM Selection & Formatting Engine ---
  const saveWebSelection = useCallback(() => {
    if (!isWeb || typeof window === "undefined" || !webEditorRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    try {
      const range = sel.getRangeAt(0);
      if (webEditorRef.current.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    } catch {}
  }, [isWeb]);

  const restoreWebSelection = useCallback(() => {
    if (!isWeb || typeof window === "undefined" || !webEditorRef.current) return;
    webEditorRef.current.focus();
    if (!savedRangeRef.current) return;
    const sel = window.getSelection();
    if (!sel) return;
    try {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    } catch {}
  }, [isWeb]);

  const ensureWebSelectionInside = useCallback(() => {
    if (!isWeb || typeof window === "undefined" || !webEditorRef.current) return;
    const sel = window.getSelection();
    const inside =
      sel &&
      sel.rangeCount > 0 &&
      webEditorRef.current.contains(sel.getRangeAt(0).commonAncestorContainer);
    if (!inside) restoreWebSelection();
  }, [isWeb, restoreWebSelection]);

  const detectWebActiveStates = useCallback(() => {
    if (!isWeb || typeof window === "undefined" || !webEditorRef.current || disabled) {
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    try {
      const range = sel.getRangeAt(0);
      if (!webEditorRef.current.contains(range.commonAncestorContainer)) return;

      let bold = false;
      let italic = false;
      let underline = false;
      let strikeThrough = false;
      let unorderedList = false;
      let orderedList = false;
      try {
        bold = document.queryCommandState("bold");
        italic = document.queryCommandState("italic");
        underline = document.queryCommandState("underline");
        strikeThrough = document.queryCommandState("strikeThrough");
        unorderedList = document.queryCommandState("insertUnorderedList");
        orderedList = document.queryCommandState("insertOrderedList");
      } catch {}

      let code = false;
      let link = false;
      let align = "";
      let formatBlock: ActiveFormatStates["formatBlock"] = "";
      let curr: Node | null = range.commonAncestorContainer;
      if (curr.nodeType === Node.TEXT_NODE) curr = curr.parentNode;

      while (curr && curr !== webEditorRef.current) {
        if (curr.nodeType === Node.ELEMENT_NODE) {
          const el = curr as HTMLElement;
          const tag = el.tagName.toLowerCase();
          if (
            tag === "b" ||
            tag === "strong" ||
            el.style.fontWeight === "bold" ||
            parseInt(el.style.fontWeight, 10) >= 600
          ) {
            bold = true;
          }
          if (tag === "i" || tag === "em" || el.style.fontStyle === "italic") {
            italic = true;
          }
          if (tag === "u" || el.style.textDecoration?.includes("underline")) {
            underline = true;
          }
          if (
            tag === "s" ||
            tag === "strike" ||
            tag === "del" ||
            el.style.textDecoration?.includes("line-through")
          ) {
            strikeThrough = true;
          }
          if (tag === "code") code = true;
          if (tag === "a") link = true;
          if (
            !formatBlock &&
            (tag === "h1" || tag === "h2" || tag === "h3" || tag === "blockquote" || tag === "pre")
          ) {
            formatBlock = tag;
          }
          if (tag === "ul") unorderedList = true;
          if (tag === "ol") orderedList = true;
          const ta = el.style.textAlign || el.getAttribute("align");
          if (ta && !align) align = ta.toLowerCase();
        }
        curr = curr.parentNode;
      }

      setActiveStates({
        bold,
        italic,
        underline,
        strikeThrough,
        code,
        link,
        unorderedList,
        orderedList,
        alignLeft: align === "left" || (!align && !unorderedList && !orderedList),
        alignCenter: align === "center",
        alignRight: align === "right",
        alignJustify: align === "justify",
        formatBlock,
      });
    } catch {}
  }, [disabled, isWeb]);

  const emitWebChange = useCallback(() => {
    if (!webEditorRef.current) return;
    const normalized = normalizeEditorHtml(webEditorRef.current.innerHTML);
    lastEmittedRef.current = normalized;
    onChange(normalized);
    detectWebActiveStates();
  }, [detectWebActiveStates, onChange]);

  useEffect(() => {
    if (!isWeb || typeof document === "undefined") return;
    const onSelection = () => {
      saveWebSelection();
      detectWebActiveStates();
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, [isWeb, saveWebSelection, detectWebActiveStates]);

  // --- Unified Command Dispatch (Web DOM & Native WebView) ---
  const runNativeJs = (js: string) => {
    webViewRef.current?.injectJavaScript(`${js}; true;`);
  };

  const execCommand = (command: string, val?: string) => {
    if (disabled) return;
    if (!isWeb) {
      runNativeJs(
        `window.execEditorCmd && window.execEditorCmd(${JSON.stringify(command)}, ${JSON.stringify(val ?? null)})`
      );
      return;
    }
    if (!webEditorRef.current) return;
    ensureWebSelectionInside();
    try {
      document.execCommand("styleWithCSS", false, "false");
    } catch {}
    document.execCommand(command, false, val);
    saveWebSelection();
    emitWebChange();
  };

  const toggleBlock = (tag: "h1" | "h2" | "h3" | "blockquote") => {
    if (disabled) return;
    if (!isWeb) {
      runNativeJs(
        `window.toggleEditorBlock && window.toggleEditorBlock(${JSON.stringify(tag)})`
      );
      return;
    }
    if (!webEditorRef.current || typeof window === "undefined") return;
    ensureWebSelectionInside();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);

    let existingBlock: HTMLElement | null = null;
    let node: Node | null = range.commonAncestorContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    while (node && node !== webEditorRef.current) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const t = (node as HTMLElement).tagName.toLowerCase();
        if (t === "h1" || t === "h2" || t === "h3" || t === "blockquote") {
          existingBlock = node as HTMLElement;
          break;
        }
      }
      node = node.parentNode;
    }

    const wrapNode = (targetTag: string, contents: Node | DocumentFragment, selectInside = true) => {
      const el = document.createElement(targetTag);
      el.appendChild(contents);
      return { el, selectInside };
    };

    if (existingBlock) {
      const currentTag = existingBlock.tagName.toLowerCase();
      const targetTag = currentTag === tag ? "p" : tag;
      const isFull =
        range.collapsed ||
        range.toString().trim() === (existingBlock.textContent || "").trim();
      if (isFull) {
        const nextEl = document.createElement(targetTag);
        while (existingBlock.firstChild) nextEl.appendChild(existingBlock.firstChild);
        existingBlock.parentNode?.replaceChild(nextEl, existingBlock);
        const nr = document.createRange();
        nr.selectNodeContents(nextEl);
        sel.removeAllRanges();
        sel.addRange(nr);
      } else {
        const { el } = wrapNode(targetTag, range.extractContents());
        range.insertNode(el);
        const nr = document.createRange();
        nr.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(nr);
      }
    } else if (!range.collapsed) {
      const { el } = wrapNode(tag, range.extractContents());
      range.insertNode(el);
      const nr = document.createRange();
      nr.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(nr);
    } else {
      let parentBlock: HTMLElement | null = null;
      let curr: Node | null = range.startContainer;
      if (curr.nodeType === Node.TEXT_NODE) curr = curr.parentNode;
      while (curr && curr !== webEditorRef.current) {
        if (curr.nodeType === Node.ELEMENT_NODE) {
          const t = (curr as HTMLElement).tagName.toLowerCase();
          if (t === "p" || t === "div") {
            parentBlock = curr as HTMLElement;
            break;
          }
        }
        curr = curr.parentNode;
      }
      if (parentBlock && parentBlock !== webEditorRef.current) {
        const nextEl = document.createElement(tag);
        while (parentBlock.firstChild) nextEl.appendChild(parentBlock.firstChild);
        parentBlock.parentNode?.replaceChild(nextEl, parentBlock);
        const nr = document.createRange();
        nr.selectNodeContents(nextEl);
        nr.collapse(false);
        sel.removeAllRanges();
        sel.addRange(nr);
      } else {
        const nextEl = document.createElement(tag);
        nextEl.innerHTML = "<br>";
        range.insertNode(nextEl);
        const nr = document.createRange();
        nr.setStart(nextEl, 0);
        nr.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nr);
      }
    }
    saveWebSelection();
    emitWebChange();
  };

  const toggleInlineCode = () => {
    if (disabled) return;
    if (!isWeb) {
      runNativeJs("window.toggleInlineCodeCmd && window.toggleInlineCodeCmd()");
      return;
    }
    if (!webEditorRef.current || typeof window === "undefined") return;
    ensureWebSelectionInside();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);

    let codeEl: HTMLElement | null = null;
    let node: Node | null = range.commonAncestorContainer;
    while (node && node !== webEditorRef.current) {
      if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName.toLowerCase() === "code") {
        codeEl = node as HTMLElement;
        break;
      }
      node = node.parentNode;
    }

    if (codeEl) {
      const parent = codeEl.parentNode;
      if (parent) {
        while (codeEl.firstChild) parent.insertBefore(codeEl.firstChild, codeEl);
        parent.removeChild(codeEl);
      }
    } else if (!range.collapsed) {
      const code = document.createElement("code");
      code.textContent = range.toString();
      range.deleteContents();
      range.insertNode(code);
      range.selectNodeContents(code);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    saveWebSelection();
    emitWebChange();
  };

  const insertHtml = (htmlSnippet: string) => {
    if (disabled) return;
    if (!isWeb) {
      runNativeJs(
        `window.insertHtmlCmd && window.insertHtmlCmd(${JSON.stringify(htmlSnippet)})`
      );
      return;
    }
    restoreWebSelection();
    document.execCommand("insertHTML", false, htmlSnippet);
    saveWebSelection();
    emitWebChange();
  };

  const insertText = (text: string) => {
    if (disabled) return;
    if (!isWeb) {
      runNativeJs(
        `window.insertTextCmd && window.insertTextCmd(${JSON.stringify(text)})`
      );
      return;
    }
    restoreWebSelection();
    document.execCommand("insertText", false, text);
    saveWebSelection();
    emitWebChange();
  };

  const openLinkModal = () => {
    if (disabled) return;
    if (!isWeb) {
      runNativeJs("window.prepareLinkContext && window.prepareLinkContext()");
      return;
    }
    saveWebSelection();
    const sel = typeof window !== "undefined" ? window.getSelection() : null;
    const text = sel ? sel.toString() : "";
    let existingUrl = "";
    let isLink = false;
    if (sel && sel.rangeCount > 0 && webEditorRef.current) {
      let node: Node | null = sel.getRangeAt(0).commonAncestorContainer;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
      while (node && node !== webEditorRef.current) {
        if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName.toLowerCase() === "a") {
          existingUrl = (node as HTMLAnchorElement).getAttribute("href") || "";
          isLink = true;
          break;
        }
        node = node.parentNode;
      }
    }
    setLinkText(text);
    setLinkUrl(existingUrl);
    setEditingLink(isLink);
    setLinkModalOpen(true);
  };

  const handleApplyLink = () => {
    const formattedUrl = formatLinkHref(linkUrl);
    if (!formattedUrl) {
      setLinkModalOpen(false);
      return;
    }
    const label = linkText.trim() || linkUrl.trim();
    if (!isWeb) {
      runNativeJs(
        `window.insertLinkCmd && window.insertLinkCmd(${JSON.stringify(formattedUrl)}, ${JSON.stringify(label)})`
      );
      setLinkModalOpen(false);
      return;
    }
    restoreWebSelection();
    const sel = typeof window !== "undefined" ? window.getSelection() : null;
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const a = document.createElement("a");
      a.href = formattedUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = label;
      a.className = "text-brand underline hover:text-brand-dark";
      range.deleteContents();
      range.insertNode(a);
      range.setStartAfter(a);
      range.setEndAfter(a);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      document.execCommand("createLink", false, formattedUrl);
    }
    saveWebSelection();
    emitWebChange();
    setLinkModalOpen(false);
  };

  const handleRemoveLink = () => {
    setLinkModalOpen(false);
    execCommand("unlink");
  };

  const handleInsertImageByUrl = () => {
    if (!imageUrl.trim()) {
      setImageModalOpen(false);
      return;
    }
    insertHtml(buildImageHtml(imageUrl, imageAlt));
    setImageModalOpen(false);
  };

  const handlePickLocalImage = async () => {
    if (mediaBusy) return;
    setMediaBusy(true);
    try {
      const picked = await pickUploadImage();
      if (!picked) return;
      const dataUrl = await readPickedFileAsDataUrl(picked);
      insertHtml(buildImageHtml(dataUrl, imageAlt || picked.name));
      setImageModalOpen(false);
    } catch (err: any) {
      showToast(err?.message || "Failed to embed image.", "error");
    } finally {
      setMediaBusy(false);
    }
  };

  const handleAttachFile = async () => {
    if (disabled || mediaBusy) return;
    if (isWeb) saveWebSelection();
    setMediaBusy(true);
    try {
      const picked = await pickUploadDocument();
      if (!picked) return;
      const dataUrl = await readPickedFileAsDataUrl(picked);
      insertHtml(buildAttachmentChipHtml(dataUrl, picked.name, picked.size));
    } catch (err: any) {
      showToast(err?.message || "Failed to attach file.", "error");
    } finally {
      setMediaBusy(false);
    }
  };

  const handleInsertTable = () => {
    const r = parseInt(tableRows, 10) || 3;
    const c = parseInt(tableCols, 10) || 3;
    insertHtml(buildTableHtml(r, c));
    setTableModalOpen(false);
  };

  const handleNativeMessage = (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data);
      if (payload?.type === "STATE") {
        const nextHtml = normalizeEditorHtml(payload.html || "");
        lastEmittedRef.current = nextHtml;
        onChange(nextHtml);
        if (typeof payload.height === "number" && payload.height > minHeight) {
          setNativeHeight(Math.min(payload.height, 640));
        }
        if (payload.activeStates) {
          setActiveStates({ ...DEFAULT_ACTIVE_STATES, ...payload.activeStates });
        }
      } else if (payload?.type === "LINK_CONTEXT") {
        setLinkText(payload.text || "");
        setLinkUrl(payload.url || "");
        setEditingLink(Boolean(payload.isEditing));
        setLinkModalOpen(true);
      }
    } catch {
      // Fallback for plain string messages
    }
  };

  const toolGroups: ToolbarItem[][] = [
    [
      { id: "undo", label: "Undo", Icon: Undo2, onPress: () => execCommand("undo") },
      { id: "redo", label: "Redo", Icon: Redo2, onPress: () => execCommand("redo") },
    ],
    [
      {
        id: "h1",
        label: "Heading 1",
        Icon: Heading1,
        active: activeStates.formatBlock === "h1",
        onPress: () => toggleBlock("h1"),
      },
      {
        id: "h2",
        label: "Heading 2",
        Icon: Heading2,
        active: activeStates.formatBlock === "h2",
        onPress: () => toggleBlock("h2"),
      },
      {
        id: "h3",
        label: "Heading 3",
        Icon: Heading3,
        active: activeStates.formatBlock === "h3",
        onPress: () => toggleBlock("h3"),
      },
    ],
    [
      {
        id: "bold",
        label: "Bold",
        Icon: Bold,
        active: activeStates.bold,
        onPress: () => execCommand("bold"),
      },
      {
        id: "italic",
        label: "Italic",
        Icon: Italic,
        active: activeStates.italic,
        onPress: () => execCommand("italic"),
      },
      {
        id: "underline",
        label: "Underline",
        Icon: Underline,
        active: activeStates.underline,
        onPress: () => execCommand("underline"),
      },
      {
        id: "strike",
        label: "Strikethrough",
        Icon: Strikethrough,
        active: activeStates.strikeThrough,
        onPress: () => execCommand("strikeThrough"),
      },
    ],
    [
      {
        id: "ul",
        label: "Bulleted list",
        Icon: List,
        active: activeStates.unorderedList,
        onPress: () => execCommand("insertUnorderedList"),
      },
      {
        id: "ol",
        label: "Numbered list",
        Icon: ListOrdered,
        active: activeStates.orderedList,
        onPress: () => execCommand("insertOrderedList"),
      },
    ],
    [
      {
        id: "quote",
        label: "Blockquote",
        Icon: Quote,
        active: activeStates.formatBlock === "blockquote",
        onPress: () => toggleBlock("blockquote"),
      },
      {
        id: "code",
        label: "Inline code",
        Icon: Code,
        active: activeStates.code,
        onPress: toggleInlineCode,
      },
      {
        id: "hr",
        label: "Horizontal line",
        Icon: Minus,
        onPress: () => execCommand("insertHorizontalRule"),
      },
    ],
    [
      {
        id: "alignLeft",
        label: "Align Left",
        Icon: AlignLeft,
        active: activeStates.alignLeft,
        onPress: () => execCommand("justifyLeft"),
      },
      {
        id: "alignCenter",
        label: "Align Center",
        Icon: AlignCenter,
        active: activeStates.alignCenter,
        onPress: () => execCommand("justifyCenter"),
      },
      {
        id: "alignRight",
        label: "Align Right",
        Icon: AlignRight,
        active: activeStates.alignRight,
        onPress: () => execCommand("justifyRight"),
      },
      {
        id: "alignJustify",
        label: "Align Justify",
        Icon: AlignJustify,
        active: activeStates.alignJustify,
        onPress: () => execCommand("justifyFull"),
      },
    ],
    [
      {
        id: "link",
        label: "Insert link",
        Icon: LinkIcon,
        active: activeStates.link || linkModalOpen,
        onPress: openLinkModal,
      },
      {
        id: "emoji",
        label: "Insert Emoji",
        Icon: Smile,
        active: emojiModalOpen,
        onPress: () => {
          if (isWeb) saveWebSelection();
          setEmojiModalOpen(true);
        },
      },
      {
        id: "attach",
        label: "Attach file",
        Icon: Paperclip,
        onPress: () => {
          void handleAttachFile();
        },
      },
      {
        id: "image",
        label: "Insert image",
        Icon: ImageIcon,
        active: imageModalOpen,
        onPress: () => {
          if (isWeb) saveWebSelection();
          setImageUrl("");
          setImageAlt("");
          setImageModalOpen(true);
        },
      },
      {
        id: "table",
        label: "Insert table",
        Icon: TableIcon,
        active: tableModalOpen,
        onPress: () => {
          if (isWeb) saveWebSelection();
          setTableRows("3");
          setTableCols("3");
          setTableModalOpen(true);
        },
      },
    ],
  ];

  const isEmpty = isEditorHtmlEmpty(value);

  return (
    <View
      style={[
        styles.shell,
        fillHeight && styles.shellFill,
        disabled && styles.shellDisabled,
      ]}
    >
      {/* Grouped Formatting Toolbar */}
      <View
        style={styles.toolbarWrap}
        {...(isWeb ? ({ onMouseDown: (e: any) => e.preventDefault?.() } as any) : {})}
      >
        <ScrollView
          horizontal={!isWeb}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.toolbarContent,
            isWeb && styles.toolbarContentWeb,
          ]}
        >
          {toolGroups.map((group, groupIdx) => (
            <View
              key={groupIdx}
              style={[
                styles.toolGroup,
                groupIdx < toolGroups.length - 1 && styles.toolGroupDivider,
              ]}
            >
              {group.map(({ id, label, Icon, active, onPress }) => (
                <Pressable
                  key={id}
                  onPress={onPress}
                  disabled={disabled || (id === "attach" && mediaBusy)}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: Boolean(active), disabled }}
                  style={({ pressed }) => [
                    styles.toolBtn,
                    active && styles.toolBtnActive,
                    pressed && !disabled && styles.toolBtnPressed,
                    disabled && styles.toolBtnDisabled,
                  ]}
                >
                  <Icon
                    size={15}
                    color={active ? COLORS.brand : COLORS.inkBody}
                  />
                </Pressable>
              ))}
            </View>
          ))}

          {onExpandFullscreen ? (
            <View style={styles.toolGroup}>
              <Pressable
                onPress={onExpandFullscreen}
                accessibilityRole="button"
                accessibilityLabel={expanded ? "Collapse editor" : "Expand editor"}
                style={({ pressed }) => [
                  styles.toolBtn,
                  pressed && styles.toolBtnPressed,
                ]}
              >
                {expanded ? (
                  <Minimize2 size={15} color={COLORS.brand} />
                ) : (
                  <Maximize2 size={15} color={COLORS.brand} />
                )}
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      </View>

      {/* Editable Surface: Browser contentEditable on Web, WebView engine on Native */}
      <View
        style={[
          styles.editorArea,
          fillHeight
            ? styles.editorAreaFill
            : isWeb
              ? { minHeight }
              : { height: Math.max(minHeight, nativeHeight) },
        ]}
      >
        {isWeb ? (
          <View style={styles.webEditorWrap}>
            {isEmpty && !disabled ? (
              <View pointerEvents="none" style={styles.webPlaceholderWrap}>
                <Text style={styles.webPlaceholderText}>{placeholder}</Text>
              </View>
            ) : null}
            {React.createElement("div", {
              ref: (node: HTMLDivElement | null) => {
                webEditorRef.current = node;
                if (node && node.innerHTML !== (value || "")) {
                  node.innerHTML = value || "";
                  lastEmittedRef.current = value || "";
                }
              },
              contentEditable: !disabled,
              suppressContentEditableWarning: true,
              spellCheck: true,
              "data-placeholder": placeholder,
              className: "rich-editor-content ahununu-web-editor",
              onInput: emitWebChange,
              onKeyUp: () => {
                saveWebSelection();
                detectWebActiveStates();
              },
              onMouseUp: () => {
                saveWebSelection();
                detectWebActiveStates();
              },
              onFocus: () => {
                saveWebSelection();
                detectWebActiveStates();
              },
              onBlur: saveWebSelection,
              style: {
                minHeight: fillHeight ? "100%" : minHeight,
                height: fillHeight ? "100%" : "auto",
                padding: 14,
                overflowY: "auto",
                cursor: disabled ? "not-allowed" : "text",
                color: disabled ? COLORS.inkMuted : COLORS.inkSecondary,
              },
            })}
          </View>
        ) : (
          <WebView<{}>
            ref={webViewRef}
            originWhitelist={["*"]}
            source={{ html: nativeDocHtml }}
            onMessage={handleNativeMessage}
            hideKeyboardAccessoryView
            keyboardDisplayRequiresUserAction={false}
            style={styles.nativeWebView}
          />
        )}
      </View>

      {/* 1. Insert / Edit Link Modal */}
      <ModalSheet
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title={editingLink ? "Edit Link" : "Insert Link"}
        footer={
          <View style={styles.modalFooter}>
            {editingLink ? (
              <Button
                variant="danger"
                compact
                onPress={handleRemoveLink}
                icon={<Unlink size={13} color={COLORS.white} />}
              >
                Remove Link
              </Button>
            ) : (
              <View />
            )}
            <View style={styles.modalBtnGroup}>
              <Button variant="secondary" compact onPress={() => setLinkModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                compact
                disabled={!linkUrl.trim()}
                onPress={handleApplyLink}
              >
                {editingLink ? "Update Link" : "Apply Link"}
              </Button>
            </View>
          </View>
        }
      >
        <Field label="Display Text">
          <Input
            value={linkText}
            onChangeText={setLinkText}
            placeholder="Link text"
          />
        </Field>
        <Field label="Link URL" required>
          <Input
            value={linkUrl}
            onChangeText={setLinkUrl}
            placeholder="https://example.com"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </Field>
      </ModalSheet>

      {/* 2. Emoji Picker Modal */}
      <ModalSheet
        open={emojiModalOpen}
        onClose={() => setEmojiModalOpen(false)}
        title="Insert Emoji"
      >
        {EMOJI_CATEGORIES.map((cat) => (
          <View key={cat.name} style={styles.emojiCategory}>
            <Text style={styles.emojiCatLabel}>{cat.name}</Text>
            <View style={styles.emojiGrid}>
              {cat.emojis.map((emoji) => (
                <Pressable
                  key={emoji}
                  onPress={() => {
                    insertText(emoji);
                    setEmojiModalOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.emojiBtn,
                    pressed && styles.emojiBtnPressed,
                  ]}
                  accessibilityLabel={`Emoji ${emoji}`}
                >
                  <Text style={styles.emojiGlyph}>{emoji}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ModalSheet>

      {/* 3. Insert Image Modal */}
      <ModalSheet
        open={imageModalOpen}
        onClose={() => setImageModalOpen(false)}
        title="Insert Image"
        footer={
          <View style={styles.modalBtnGroupRight}>
            <Button variant="secondary" compact onPress={() => setImageModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              compact
              disabled={!imageUrl.trim()}
              onPress={handleInsertImageByUrl}
            >
              Insert Image
            </Button>
          </View>
        }
      >
        <Field label="Image Web URL">
          <Input
            value={imageUrl}
            onChangeText={setImageUrl}
            placeholder="https://example.com/image.png"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </Field>
        <Field label="Alt Description (optional)">
          <Input
            value={imageAlt}
            onChangeText={setImageAlt}
            placeholder="e.g. Route chart diagram"
          />
        </Field>
        <View style={styles.orRow}>
          <View style={styles.orLine} />
          <Text style={styles.orLabel}>OR</Text>
          <View style={styles.orLine} />
        </View>
        <Button
          variant="secondary"
          loading={mediaBusy}
          onPress={() => {
            void handlePickLocalImage();
          }}
          icon={<Plus size={14} color={COLORS.brand} />}
        >
          Upload Local Image
        </Button>
      </ModalSheet>

      {/* 4. Insert Table Modal */}
      <ModalSheet
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title="Insert Table"
        footer={
          <View style={styles.modalBtnGroupRight}>
            <Button variant="secondary" compact onPress={() => setTableModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" compact onPress={handleInsertTable}>
              Create Table
            </Button>
          </View>
        }
      >
        <View style={styles.tableInputsRow}>
          <View style={styles.flex}>
            <Field label="Rows (1–10)">
              <Input
                value={tableRows}
                onChangeText={setTableRows}
                keyboardType="numeric"
                placeholder="3"
              />
            </Field>
          </View>
          <View style={styles.flex}>
            <Field label="Columns (1–8)">
              <Input
                value={tableCols}
                onChangeText={setTableCols}
                keyboardType="numeric"
                placeholder="3"
              />
            </Field>
          </View>
        </View>
        <Text style={styles.tableHint}>
          Creates a table with a styled header row and {parseInt(tableRows, 10) || 3} data row(s).
        </Text>
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shell: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    backgroundColor: COLORS.surface,
    overflow: "hidden",
  },
  shellFill: {
    flex: 1,
    minHeight: 0,
  },
  shellDisabled: {
    opacity: 0.72,
    backgroundColor: COLORS.canvas,
  },
  editorAreaFill: {
    flex: 1,
    minHeight: 0,
  },
  toolbarWrap: {
    backgroundColor: COLORS.canvas,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  toolbarContent: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 7,
    alignItems: "center",
    gap: 6,
  },
  toolbarContentWeb: {
    flexWrap: "wrap",
    flexDirection: "row",
  },
  toolGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  toolGroupDivider: {
    paddingRight: 7,
    borderRightWidth: 1,
    borderRightColor: COLORS.borderStrong,
  },
  toolBtn: {
    width: 30,
    height: 30,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  toolBtnActive: {
    backgroundColor: COLORS.brandTint,
  },
  toolBtnPressed: {
    backgroundColor: COLORS.surfaceSubtle,
  },
  toolBtnDisabled: {
    opacity: 0.4,
  },
  editorArea: {
    backgroundColor: COLORS.surface,
  },
  webEditorWrap: {
    position: "relative",
    flex: 1,
  },
  webPlaceholderWrap: {
    position: "absolute",
    top: 14,
    left: 14,
    right: 14,
    zIndex: 1,
  },
  webPlaceholderText: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: COLORS.inkSubtle,
  },
  nativeWebView: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  modalFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  modalBtnGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalBtnGroupRight: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  emojiCategory: {
    gap: 8,
  },
  emojiCatLabel: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.inkMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  emojiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  emojiBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emojiBtnPressed: {
    backgroundColor: COLORS.brandSoft,
    borderColor: COLORS.brand,
  },
  emojiGlyph: {
    fontSize: 18,
  },
  orRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  orLabel: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: COLORS.inkSubtle,
  },
  tableInputsRow: {
    flexDirection: "row",
    gap: 12,
  },
  tableHint: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
});

export default RichTextEditor;
