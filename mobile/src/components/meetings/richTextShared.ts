/**
 * Shared CSS, HTML builders, normalization helpers, emoji catalog, and DOM
 * editing script for RichTextEditor, RichTextEditorModal, and RichTextViewer
 * aligned 1:1 with frontend/src/components/editor/RichTextEditor.tsx and frontend/src/index.css.
 */
import { Platform } from "react-native";

export interface ActiveFormatStates {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikeThrough: boolean;
  code: boolean;
  link: boolean;
  unorderedList: boolean;
  orderedList: boolean;
  alignLeft: boolean;
  alignCenter: boolean;
  alignRight: boolean;
  alignJustify: boolean;
  formatBlock: "" | "h1" | "h2" | "h3" | "blockquote" | "pre";
}

export const DEFAULT_ACTIVE_STATES: ActiveFormatStates = {
  bold: false,
  italic: false,
  underline: false,
  strikeThrough: false,
  code: false,
  link: false,
  unorderedList: false,
  orderedList: false,
  alignLeft: true,
  alignCenter: false,
  alignRight: false,
  alignJustify: false,
  formatBlock: "",
};

export const EMOJI_CATEGORIES = [
  {
    name: "Logistics & Work",
    emojis: ["📦", "🚚", "🚛", "📋", "📊", "📈", "📌", "📎", "💼", "🏢", "📍", "⏱️", "🗓️", "🔍", "✈️", "🚢"],
  },
  {
    name: "Status & Signals",
    emojis: ["✅", "❌", "⚠️", "ℹ️", "🔔", "💡", "🎯", "🚀", "⏳", "🔒", "⭐", "🔥", "🤝", "👍", "👎", "👏"],
  },
  {
    name: "Emotions & Actions",
    emojis: ["😀", "😊", "🙂", "🤔", "🧐", "😎", "😇", "🎉", "🙌", "💬", "📝", "✍️", "💪", "✨", "☕"],
  },
] as const;

export const PROSE_CSS = `
  .prose-content, .rich-editor-content {
    color: #3B5166;
    font-size: 14px;
    line-height: 1.6;
    word-wrap: break-word;
    overflow-wrap: anywhere;
  }
  .prose-content b, .rich-editor-content b,
  .prose-content strong, .rich-editor-content strong {
    font-weight: 700 !important;
  }
  .prose-content i, .rich-editor-content i,
  .prose-content em, .rich-editor-content em {
    font-style: italic !important;
  }
  .prose-content u, .rich-editor-content u {
    text-decoration: underline !important;
  }
  .prose-content s, .rich-editor-content s,
  .prose-content strike, .rich-editor-content strike,
  .prose-content del, .rich-editor-content del {
    text-decoration: line-through !important;
  }
  .prose-content h1, .rich-editor-content h1 {
    font-size: 1.4rem;
    font-weight: 700;
    color: #1E293B;
    margin: 0.75rem 0 0.35rem;
    line-height: 1.3;
  }
  .prose-content h2, .rich-editor-content h2 {
    font-size: 1.2rem;
    font-weight: 600;
    color: #1E293B;
    margin: 0.6rem 0 0.3rem;
    line-height: 1.35;
  }
  .prose-content h3, .rich-editor-content h3 {
    font-size: 1.05rem;
    font-weight: 600;
    color: #1E293B;
    margin: 0.5rem 0 0.25rem;
    line-height: 1.4;
  }
  .prose-content pre, .rich-editor-content pre {
    background-color: #F8FAFC;
    border: 1px solid #E2E8F0;
    border-radius: 0.5rem;
    padding: 0.6rem 0.85rem;
    font-family: monospace;
    font-size: 0.85rem;
    overflow-x: auto;
    margin: 0.5rem 0;
    color: #0F172A;
  }
  .prose-content code, .rich-editor-content code {
    background-color: #F1F5F9;
    border-radius: 0.25rem;
    padding: 0.15rem 0.35rem;
    font-family: monospace;
    font-size: 0.85em;
    color: #0F172A;
  }
  .prose-content hr, .rich-editor-content hr {
    border: none;
    border-top: 1px solid #E2E8F0;
    margin: 1rem 0;
  }
  .prose-content ul, .rich-editor-content ul {
    list-style-type: disc;
    padding-left: 1.5rem;
    margin: 0.35rem 0;
  }
  .prose-content ol, .rich-editor-content ol {
    list-style-type: decimal;
    padding-left: 1.5rem;
    margin: 0.35rem 0;
  }
  .prose-content li, .rich-editor-content li {
    margin: 0.15rem 0;
  }
  .prose-content p, .rich-editor-content p {
    margin: 0.25rem 0;
    line-height: 1.6;
  }
  .prose-content a, .rich-editor-content a {
    color: #0B7A6B;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .prose-content a[download], .rich-editor-content a[download] {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid #E4E7EC;
    background-color: #F6F7F9;
    margin: 4px 0;
    font-family: monospace;
    font-size: 12px;
    color: #28394A;
    text-decoration: none;
  }
  .prose-content table, .rich-editor-content table {
    width: 100%;
    border-collapse: collapse;
    margin: 0.5rem 0;
    font-size: 0.875rem;
    border-radius: 0.5rem;
    overflow: hidden;
    border: 1px solid #E4E7EC;
  }
  .prose-content th, .rich-editor-content th {
    background-color: #F6F7F9;
    border: 1px solid #E4E7EC;
    padding: 0.5rem 0.75rem;
    font-weight: 600;
    text-align: left;
    color: #28394A;
  }
  .prose-content td, .rich-editor-content td {
    border: 1px solid #E4E7EC;
    padding: 0.5rem 0.75rem;
    color: #3B5166;
    min-width: 50px;
  }
  .prose-content blockquote, .rich-editor-content blockquote {
    border-left: 3px solid #0B7A6B;
    padding-left: 0.875rem;
    margin: 0.5rem 0;
    font-style: italic;
    color: #5B6B7A;
  }
  .prose-content img, .rich-editor-content img {
    max-width: 100%;
    height: auto;
    border-radius: 0.5rem;
    margin: 0.5rem 0;
    border: 1px solid #E4E7EC;
  }
`;

const WEB_STYLE_TAG_ID = "ahununu-prose-styles";

/**
 * Inject shared .prose-content and .rich-editor-content styles once on Expo Web.
 */
export function ensureWebProseStyles(): void {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  if (document.getElementById(WEB_STYLE_TAG_ID)) return;
  const styleEl = document.createElement("style");
  styleEl.id = WEB_STYLE_TAG_ID;
  styleEl.textContent = `
    ${PROSE_CSS}
    .ahununu-web-editor:focus { outline: none; }
    .ahununu-web-editor:empty:before {
      content: attr(data-placeholder);
      color: #98A5B3;
      pointer-events: none;
      display: block;
    }
    .ahununu-viewer-prose table { display: block; overflow-x: auto; }
  `;
  document.head.appendChild(styleEl);
}

export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function escapeHtmlAttr(str: string): string {
  return escapeHtml(str).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/**
 * Normalize blank editor HTML produced by contentEditable engines to "", matching web.
 */
export function normalizeEditorHtml(html?: string | null): string {
  if (!html) return "";
  const trimmed = html.trim();
  if (
    trimmed === "" ||
    trimmed === "<p><br></p>" ||
    trimmed === "<br>" ||
    trimmed === "<div><br></div>"
  ) {
    return "";
  }
  const hasVisualEmbed = /<(img|table|hr)\b|download=/i.test(html);
  const plain = html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .trim();
  if (!plain && !hasVisualEmbed) {
    return "";
  }
  return html;
}

export function isEditorHtmlEmpty(html?: string | null): boolean {
  return normalizeEditorHtml(html) === "";
}

export function formatLinkHref(rawUrl: string): string {
  const clean = rawUrl.trim();
  if (!clean) return "";
  if (
    clean.startsWith("http://") ||
    clean.startsWith("https://") ||
    clean.startsWith("mailto:") ||
    clean.startsWith("tel:")
  ) {
    return clean;
  }
  return `https://${clean}`;
}

export function formatAttachmentSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  return bytes > 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

export function buildImageHtml(src: string, alt?: string): string {
  const safeSrc = escapeHtmlAttr(src.trim());
  const safeAlt = escapeHtmlAttr((alt || "").trim() || "Image");
  return `<img src="${safeSrc}" alt="${safeAlt}" style="max-width:100%; height:auto; border-radius:8px; margin:8px 0; border:1px solid #E4E7EC;" />`;
}

export function buildAttachmentChipHtml(
  dataUrl: string,
  fileName: string,
  fileSizeBytes?: number
): string {
  const safeUrl = escapeHtmlAttr(dataUrl);
  const safeNameAttr = escapeHtmlAttr(fileName);
  const safeNameHtml = escapeHtml(fileName);
  const sizeStr = escapeHtml(formatAttachmentSize(fileSizeBytes));
  return `<a href="${safeUrl}" download="${safeNameAttr}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate2-200 bg-slate2-50 my-1 font-mono text-xs text-slate2-700 hover:bg-slate2-100 hover:text-brand transition-colors no-underline" contenteditable="false">📎 <span class="font-medium">${safeNameHtml}</span> <span class="text-slate2-400">(${sizeStr})</span></a>&nbsp;`;
}

export function buildTableHtml(rows: number, cols: number): string {
  const safeRows = Math.max(1, Math.min(10, Math.floor(rows) || 1));
  const safeCols = Math.max(1, Math.min(8, Math.floor(cols) || 1));

  let html =
    '<table style="width:100%; border-collapse:collapse; margin:12px 0; border:1px solid #E4E7EC; border-radius:8px; overflow:hidden;"><thead><tr>';
  for (let c = 1; c <= safeCols; c++) {
    html += `<th style="border:1px solid #E4E7EC; background-color:#F6F7F9; padding:8px 12px; font-weight:600; text-align:left; color:#28394A; font-size:13px;">Header ${c}</th>`;
  }
  html += "</tr></thead><tbody>";
  for (let r = 1; r <= safeRows; r++) {
    html += "<tr>";
    for (let c = 1; c <= safeCols; c++) {
      html += `<td style="border:1px solid #E4E7EC; padding:8px 12px; color:#3B5166; font-size:13px;">Data ${r}, ${c}</td>`;
    }
    html += "</tr>";
  }
  html += "</tbody></table><p><br></p>";
  return html;
}

/**
 * Browser / WebView DOM script implementing selection memory, active state detection,
 * block/code/link toggling, and HTML normalization matching web RichTextEditor.
 */
export function buildNativeEditorHtml({
  initialHtml,
  placeholder,
}: {
  initialHtml: string;
  placeholder: string;
}): string {
  const safeInitial = JSON.stringify(initialHtml || "");
  const safePlaceholder = JSON.stringify(placeholder || "Write meeting minutes...");
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    min-height: 100%;
    font-family: -apple-system, Roboto, sans-serif;
    background: #FFFFFF;
    color: #1E293B;
  }
  #editor {
    min-height: 100vh;
    padding: 14px 16px;
    outline: none;
    color: #28394A;
  }
  #editor:empty:before {
    content: attr(data-placeholder);
    color: #98A5B3;
    pointer-events: none;
    display: block;
  }
  ${PROSE_CSS}
</style>
</head>
<body>
  <div id="editor" class="rich-editor-content" contenteditable="true" spellcheck="true" data-placeholder=${safePlaceholder}></div>
  <script>
    (function() {
      var ed = document.getElementById('editor');
      ed.innerHTML = ${safeInitial};
      var savedRange = null;

      function normalizeHtml(raw) {
        var trimmed = (raw || '').trim();
        if (!trimmed || trimmed === '<p><br></p>' || trimmed === '<br>' || trimmed === '<div><br></div>') {
          return '';
        }
        return raw;
      }

      function saveSelection() {
        var sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        try {
          var range = sel.getRangeAt(0);
          if (ed.contains(range.commonAncestorContainer)) {
            savedRange = range.cloneRange();
          }
        } catch (e) {}
      }

      function restoreSelection() {
        ed.focus();
        if (!savedRange) return;
        var sel = window.getSelection();
        if (!sel) return;
        try {
          sel.removeAllRanges();
          sel.addRange(savedRange);
        } catch (e) {}
      }

      function ensureSelectionInside() {
        var sel = window.getSelection();
        var inside = sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer);
        if (!inside) restoreSelection();
      }

      function computeActiveStates() {
        var sel = window.getSelection();
        var state = {
          bold: false, italic: false, underline: false, strikeThrough: false,
          code: false, link: false, unorderedList: false, orderedList: false,
          alignLeft: true, alignCenter: false, alignRight: false, alignJustify: false,
          formatBlock: ''
        };
        if (!sel || sel.rangeCount === 0) return state;
        try {
          var range = sel.getRangeAt(0);
          if (!ed.contains(range.commonAncestorContainer)) return state;
          state.bold = !!document.queryCommandState('bold');
          state.italic = !!document.queryCommandState('italic');
          state.underline = !!document.queryCommandState('underline');
          state.strikeThrough = !!document.queryCommandState('strikeThrough');
          state.unorderedList = !!document.queryCommandState('insertUnorderedList');
          state.orderedList = !!document.queryCommandState('insertOrderedList');

          var align = '';
          var curr = range.commonAncestorContainer;
          if (curr.nodeType === 3) curr = curr.parentNode;
          while (curr && curr !== ed) {
            if (curr.nodeType === 1) {
              var tag = curr.tagName.toLowerCase();
              if (tag === 'b' || tag === 'strong' || curr.style.fontWeight === 'bold' || parseInt(curr.style.fontWeight, 10) >= 600) state.bold = true;
              if (tag === 'i' || tag === 'em' || curr.style.fontStyle === 'italic') state.italic = true;
              if (tag === 'u' || (curr.style.textDecoration && curr.style.textDecoration.indexOf('underline') !== -1)) state.underline = true;
              if (tag === 's' || tag === 'strike' || tag === 'del' || (curr.style.textDecoration && curr.style.textDecoration.indexOf('line-through') !== -1)) state.strikeThrough = true;
              if (tag === 'code') state.code = true;
              if (tag === 'a') state.link = true;
              if ((tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'blockquote' || tag === 'pre') && !state.formatBlock) state.formatBlock = tag;
              if (tag === 'ul') state.unorderedList = true;
              if (tag === 'ol') state.orderedList = true;
              var ta = curr.style.textAlign || curr.getAttribute('align');
              if (ta && !align) align = ta.toLowerCase();
            }
            curr = curr.parentNode;
          }
          state.alignLeft = align === 'left' || (!align && !state.unorderedList && !state.orderedList);
          state.alignCenter = align === 'center';
          state.alignRight = align === 'right';
          state.alignJustify = align === 'justify';
        } catch (e) {}
        return state;
      }

      function emitState() {
        var contentHeight = Math.max(ed.scrollHeight + 16, 180);
        var payload = {
          type: 'STATE',
          html: normalizeHtml(ed.innerHTML),
          height: contentHeight,
          activeStates: computeActiveStates()
        };
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }

      ed.addEventListener('input', function() {
        saveSelection();
        emitState();
      });
      document.addEventListener('selectionchange', function() {
        saveSelection();
        emitState();
      });

      window.setEditorContent = function(html) {
        var next = html || '';
        if (ed.innerHTML !== next) {
          ed.innerHTML = next;
        }
        emitState();
      };

      window.setEditorEditable = function(enabled) {
        ed.setAttribute('contenteditable', enabled ? 'true' : 'false');
      };

      window.execEditorCmd = function(cmd, val) {
        ensureSelectionInside();
        try { document.execCommand('styleWithCSS', false, 'false'); } catch (e) {}
        document.execCommand(cmd, false, val === undefined ? null : val);
        saveSelection();
        emitState();
      };

      window.toggleEditorBlock = function(tag) {
        ensureSelectionInside();
        var sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        var range = sel.getRangeAt(0);

        var existingBlock = null;
        var node = range.commonAncestorContainer;
        if (node.nodeType === 3) node = node.parentNode;
        while (node && node !== ed) {
          if (node.nodeType === 1) {
            var t = node.tagName.toLowerCase();
            if (t === 'h1' || t === 'h2' || t === 'h3' || t === 'blockquote') {
              existingBlock = node;
              break;
            }
          }
          node = node.parentNode;
        }

        if (existingBlock) {
          var currentTag = existingBlock.tagName.toLowerCase();
          var isFull = range.collapsed || range.toString().trim() === (existingBlock.textContent || '').trim();
          var targetTag = currentTag === tag ? 'p' : tag;
          if (isFull) {
            var el = document.createElement(targetTag);
            while (existingBlock.firstChild) el.appendChild(existingBlock.firstChild);
            existingBlock.parentNode.replaceChild(el, existingBlock);
            var nr = document.createRange();
            nr.selectNodeContents(el);
            sel.removeAllRanges();
            sel.addRange(nr);
          } else {
            var frag = range.extractContents();
            var wrapped = document.createElement(targetTag);
            wrapped.appendChild(frag);
            range.insertNode(wrapped);
            var nr2 = document.createRange();
            nr2.selectNodeContents(wrapped);
            sel.removeAllRanges();
            sel.addRange(nr2);
          }
        } else if (!range.collapsed) {
          var frag2 = range.extractContents();
          var headEl = document.createElement(tag);
          headEl.appendChild(frag2);
          range.insertNode(headEl);
          var nr3 = document.createRange();
          nr3.selectNodeContents(headEl);
          sel.removeAllRanges();
          sel.addRange(nr3);
        } else {
          var pBlock = null;
          var cur = range.startContainer;
          if (cur.nodeType === 3) cur = cur.parentNode;
          while (cur && cur !== ed) {
            if (cur.nodeType === 1 && (cur.tagName.toLowerCase() === 'p' || cur.tagName.toLowerCase() === 'div')) {
              pBlock = cur;
              break;
            }
            cur = cur.parentNode;
          }
          if (pBlock && pBlock !== ed) {
            var rep = document.createElement(tag);
            while (pBlock.firstChild) rep.appendChild(pBlock.firstChild);
            pBlock.parentNode.replaceChild(rep, pBlock);
            var nr4 = document.createRange();
            nr4.selectNodeContents(rep);
            nr4.collapse(false);
            sel.removeAllRanges();
            sel.addRange(nr4);
          } else {
            var newEl = document.createElement(tag);
            newEl.innerHTML = '<br>';
            range.insertNode(newEl);
            var nr5 = document.createRange();
            nr5.setStart(newEl, 0);
            nr5.collapse(true);
            sel.removeAllRanges();
            sel.addRange(nr5);
          }
        }
        saveSelection();
        emitState();
      };

      window.toggleInlineCodeCmd = function() {
        ensureSelectionInside();
        var sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        var range = sel.getRangeAt(0);
        var node = range.commonAncestorContainer;
        var codeEl = null;
        while (node && node !== ed) {
          if (node.nodeType === 1 && node.tagName.toLowerCase() === 'code') {
            codeEl = node;
            break;
          }
          node = node.parentNode;
        }
        if (codeEl) {
          var parent = codeEl.parentNode;
          if (parent) {
            while (codeEl.firstChild) parent.insertBefore(codeEl.firstChild, codeEl);
            parent.removeChild(codeEl);
          }
        } else if (!range.collapsed) {
          var code = document.createElement('code');
          code.textContent = range.toString();
          range.deleteContents();
          range.insertNode(code);
          range.selectNodeContents(code);
          sel.removeAllRanges();
          sel.addRange(range);
        }
        saveSelection();
        emitState();
      };

      window.prepareLinkContext = function() {
        saveSelection();
        var sel = window.getSelection();
        var text = sel ? sel.toString() : '';
        var url = '';
        var isEditing = false;
        if (sel && sel.rangeCount > 0) {
          var node = sel.getRangeAt(0).commonAncestorContainer;
          if (node.nodeType === 3) node = node.parentNode;
          while (node && node !== ed) {
            if (node.nodeType === 1 && node.tagName.toLowerCase() === 'a') {
              url = node.getAttribute('href') || '';
              isEditing = true;
              break;
            }
            node = node.parentNode;
          }
        }
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'LINK_CONTEXT',
            text: text,
            url: url,
            isEditing: isEditing
          }));
        }
      };

      window.insertLinkCmd = function(href, text) {
        restoreSelection();
        var sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          var range = sel.getRangeAt(0);
          var a = document.createElement('a');
          a.href = href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = text;
          a.className = 'text-brand underline hover:text-brand-dark';
          range.deleteContents();
          range.insertNode(a);
          range.setStartAfter(a);
          range.setEndAfter(a);
          sel.removeAllRanges();
          sel.addRange(range);
        } else {
          document.execCommand('createLink', false, href);
        }
        saveSelection();
        emitState();
      };

      window.insertHtmlCmd = function(htmlSnippet) {
        restoreSelection();
        document.execCommand('insertHTML', false, htmlSnippet);
        saveSelection();
        emitState();
      };

      window.insertTextCmd = function(text) {
        restoreSelection();
        document.execCommand('insertText', false, text);
        saveSelection();
        emitState();
      };

      emitState();
    })();
  </script>
</body>
</html>`;
}
