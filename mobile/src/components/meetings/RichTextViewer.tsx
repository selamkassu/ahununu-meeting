import React, { useMemo, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { COLORS, FONTS } from "../../theme/tokens";
import { isHtmlContent } from "../../utils/formatters";

/**
 * Renders either plain text or HTML recorded by the web RichTextEditor
 * using the exact .prose-content styling from frontend/src/index.css.
 */
export function RichTextViewer({
  content,
  minHeight = 40,
}: {
  content?: string | null;
  minHeight?: number;
}) {
  const [height, setHeight] = useState(minHeight);

  const isHtml = useMemo(() => isHtmlContent(content), [content]);

  const htmlDoc = useMemo(() => {
    if (!content || !isHtml) return "";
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
    font-size: 14px;
    line-height: 1.55;
    color: #3B5166;
    background: transparent;
    word-wrap: break-word;
  }
  h1 { font-size: 18px; font-weight: 700; color: #16202A; margin: 10px 0 4px; }
  h2 { font-size: 16px; font-weight: 600; color: #16202A; margin: 8px 0 4px; }
  h3 { font-size: 14.5px; font-weight: 600; color: #16202A; margin: 6px 0 4px; }
  p { margin: 4px 0; }
  ul, ol { padding-left: 20px; margin: 4px 0; }
  li { margin: 2px 0; }
  a { color: #0B7A6B; text-decoration: underline; }
  blockquote {
    border-left: 3px solid #0B7A6B;
    padding-left: 10px;
    margin: 6px 0;
    font-style: italic;
    color: #5B6B7A;
  }
  pre {
    background: #F8FAFC;
    border: 1px solid #E2E8F0;
    border-radius: 6px;
    padding: 8px;
    overflow-x: auto;
    font-family: monospace;
    font-size: 12.5px;
  }
  code {
    background: #F1F5F9;
    padding: 2px 4px;
    border-radius: 4px;
    font-family: monospace;
    font-size: 12.5px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0;
    font-size: 12.5px;
  }
  th, td {
    border: 1px solid #E4E7EC;
    padding: 6px 8px;
    text-align: left;
  }
  th { background: #F6F7F9; font-weight: 600; color: #28394A; }
  img { max-width: 100%; height: auto; border-radius: 6px; }
</style>
</head>
<body>
  <div id="root">${content}</div>
  <script>
    function reportHeight() {
      var h = document.getElementById('root').scrollHeight;
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(String(Math.max(h + 8, ${minHeight})));
    }
    window.addEventListener('load', reportHeight);
    setTimeout(reportHeight, 120);
  </script>
</body>
</html>`;
  }, [content, isHtml, minHeight]);

  if (!content || !content.trim()) return null;

  if (!isHtml) {
    return <Text style={styles.plainText}>{content}</Text>;
  }

  if (Platform.OS === "web") {
    return (
      <View style={{ minHeight: Math.max(height, 120) }}>
        {React.createElement("iframe", {
          srcDoc: htmlDoc,
          sandbox: "allow-same-origin",
          title: "Minutes content",
          style: {
            border: "none",
            width: "100%",
            minHeight: Math.max(height, 140),
            backgroundColor: "transparent",
          },
        })}
      </View>
    );
  }

  return (
    <View style={{ height }}>
      <WebView
        originWhitelist={["*"]}
        source={{ html: htmlDoc }}
        scrollEnabled={false}
        style={styles.webView}
        onMessage={(e) => {
          const parsed = Number(e.nativeEvent.data);
          if (!Number.isNaN(parsed) && parsed > 20) {
            setHeight(parsed);
          }
        }}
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
  webView: {
    backgroundColor: "transparent",
    flex: 1,
  },
});
