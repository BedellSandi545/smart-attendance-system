"use client";

import { useEffect } from "react";
import "./globals.css";

/**
 * Last-resort boundary: replaces the root layout when the layout itself throws,
 * so it must render its own <html> and <body>.
 */
export default function GlobalError({ error, unstable_retry, reset }) {
  const retry = unstable_retry || reset;

  useEffect(() => {
    console.error("[ULK SSAS] Fatal application error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <title>Application error — ULK SSAS</title>
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#f8f9fa",
            padding: 24,
            fontFamily: "system-ui, sans-serif",
            color: "#0f172a",
          }}
        >
          <div
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: 16,
              padding: 34,
              maxWidth: 460,
              textAlign: "center",
              boxShadow: "0 8px 32px rgba(0,0,0,0.08)",
            }}
          >
            <h1 style={{ fontSize: 21, fontWeight: 800, marginBottom: 10 }}>
              Application error
            </h1>
            <p
              style={{
                fontSize: 14,
                color: "#475569",
                lineHeight: 1.65,
                marginBottom: 22,
              }}
            >
              ULK SSAS could not start. Please reload the page. If this keeps
              happening, contact your system administrator.
            </p>
            <button
              onClick={() => retry?.()}
              style={{
                padding: "11px 24px",
                borderRadius: 10,
                border: "none",
                background: "#38b000",
                color: "#fff",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Reload
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
