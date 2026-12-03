import React, { useEffect, useMemo, useState } from "react";
import { Linking, Platform, StyleSheet, Text, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { shareDataUriAttachment } from "../../lib/files";
import { COLORS, FONTS } from "../../theme/tokens";
import { isHtmlContent } from "../../utils/formatters";
import { useToast } from "../ui/Toast";
import { ensureWebProseStyles, PROSE_CSS } from "./richTextShared";

/**
 * Renders plain text or rich HTML created by either the web portal or mobile
 * RichTextEditor using exact .prose-content rules across Native and Expo Web.
 */
export function RichTextViewer({
  content,
  minHeight = 40,
}: {
  content?: string | null;
  minHeight?: number;
}) {
  const { showToast } = useToast();
  const [height, setHeight] = useState(minHeight);
  const isWeb = Platform.OS === "web";

  const isHtml = useMemo(() => isHtmlContent(content), [content]);

  useEffect(() => {
    if (isWeb && isHtml) {
      ensureWebProseStyles();
    }
  }, [isWeb, isHtml]);

  const htmlDoc = useMemo(() => {
    if (!content || !isHtml || isWeb) return "";
    return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    font-family: -apple-system, Roboto, sans-serif;
    background: transparent;
  }
  .prose-content table { display: block; overflow-x: auto; }
  ${PROSE_CSS}
</style>
</head>
<body>
  <div id="root" class="prose-content">${content}</div>
  <script>
    (function() {
      var root = document.getElementById('root');
      function reportHeight() {
        var h = root ? root.scrollHeight : ${minHeight};
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'HEIGHT',
            height: Math.max(h + 8, ${minHeight})
          }));
        }
      }
      window.addEventListener('load', reportHeight);
      if (typeof ResizeObserver !== 'undefined' && root) {
        new ResizeObserver(reportHeight).observe(root);
      }
      var imgs = root ? root.querySelectorAll('img') : [];
      for (var i = 0; i < imgs.length; i++) {
        imgs[i].addEventListener('load', reportHeight);
      }
      document.addEventListener('click', function(e) {
        var anchor = e.target && e.target.closest ? e.target.closest('a') : null;
        if (!anchor) return;
        var href = anchor.getAttribute('href') || '';
        if (!href) return;
        e.preventDefault();
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: href.indexOf('data:') === 0 ? 'DOWNLOAD_DATA_URI' : 'OPEN_LINK',
            href: href,
            fileName: anchor.getAttribute('download') || 'attachment'
          }));
        }
      });
      setTimeout(reportHeight, 120);
    })();
  </script>
</body>
</html>`;
  }, [content, isHtml, isWeb, minHeight]);

  if (!content || !content.trim()) return null;

  if (!isHtml) {
    return <Text style={styles.plainText}>{content}</Text>;
  }

  if (isWeb) {
    return (
      <View style={styles.webWrap}>
        {React.createElement("div", {
          className: "prose-content ahununu-viewer-prose",
          dangerouslySetInnerHTML: { __html: content },
          onClick: (e: React.MouseEvent<HTMLDivElement>) => {
            const target = e.target as HTMLElement | null;
            const anchor = target?.closest?.("a") as HTMLAnchorElement | null;
            if (!anchor) return;
            const href = anchor.getAttribute("href") || "";
            if (href && !anchor.hasAttribute("download") && !href.startsWith("data:")) {
              anchor.setAttribute("target", "_blank");
              anchor.setAttribute("rel", "noopener noreferrer");
            }
          },
          style: {
            minHeight,
          },
        })}
      </View>
    );
  }

  const handleNativeMessage = (e: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg?.type === "HEIGHT" && typeof msg.height === "number" && msg.height > 20) {
        setHeight(msg.height);
      } else if (msg?.type === "OPEN_LINK" && msg.href) {
        Linking.openURL(String(msg.href)).catch(() =>
          showToast("Could not open link.", "error")
        );
      } else if (msg?.type === "DOWNLOAD_DATA_URI" && msg.href) {
        shareDataUriAttachment(String(msg.href), String(msg.fileName || "attachment")).catch(
          (err: any) => showToast(err?.message || "Failed to open attachment.", "error")
        );
      }
    } catch {
      const parsed = Number(e.nativeEvent.data);
      if (!Number.isNaN(parsed) && parsed > 20) {
        setHeight(parsed);
      }
    }
  };

  return (
    <View style={{ height }}>
      <WebView
        originWhitelist={["*"]}
        source={{ html: htmlDoc }}
        scrollEnabled={false}
        style={styles.webView}
        onShouldStartLoadWithRequest={(req) => {
          if (req.url === "about:blank" || req.url.startsWith("data:")) {
            return true;
          }
          Linking.openURL(req.url).catch(() => {});
          return false;
        }}
        onMessage={handleNativeMessage}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  plainText: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    color: COLORS.inkBody,
    lineHeight: 20,
  },
  webWrap: {
    width: "100%",
  },
  webView: {
    backgroundColor: "transparent",
    flex: 1,
  },
});
