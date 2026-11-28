import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

/**
 * Custom HTML root shell for static/HTML Web renders so the portal renders on
 * its exact canvas (#F6F7F9) with full-height root flex layout.
 */
export default function RootHtml({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              html, body {
                height: 100%;
                background-color: #F6F7F9;
                color: #16202A;
                margin: 0;
              }
              #root {
                display: flex;
                flex: 1;
                flex-direction: column;
                width: 100%;
                height: 100%;
                min-height: 0;
                overflow: hidden;
                background-color: #F6F7F9;
              }
            `,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
