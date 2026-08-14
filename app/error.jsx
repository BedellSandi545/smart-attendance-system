"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

/**
 * Catches uncaught render/runtime errors in any route below the root layout so
 * the user sees an explanation and a way forward instead of a blank screen.
 */
export default function RouteError({ error, unstable_retry, reset }) {
  const router = useRouter();
  const retry = unstable_retry || reset;

  useEffect(() => {
    console.error("[ULK SSAS] Unhandled route error:", error);
  }, [error]);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--bg)",
        padding: 24,
      }}
    >
      <div
        className="card"
        style={{ padding: 34, maxWidth: 480, textAlign: "center" }}
      >
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: "50%",
            background: "var(--danger-bg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 18px",
          }}
        >
          <AlertTriangle size={27} color="var(--danger)" />
        </div>

        <h1
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 21,
            fontWeight: 800,
            marginBottom: 10,
          }}
        >
          Something went wrong
        </h1>

        <p
          style={{
            fontSize: 14,
            color: "var(--text-muted)",
            lineHeight: 1.65,
            marginBottom: 18,
          }}
        >
          This page could not finish loading. Your data is safe — try again, and
          if the problem continues let your system administrator know.
        </p>

        {error?.message && (
          <div
            className="alert alert-error"
            style={{
              marginBottom: 20,
              textAlign: "left",
              fontFamily: "monospace",
              fontSize: 12,
            }}
          >
            {error.message}
            {error.digest ? ` (ref: ${error.digest})` : ""}
          </div>
        )}

        <div style={{ display: "flex", gap: 10 }}>
          <button
            className="btn btn-ghost"
            style={{ flex: 1, gap: 8 }}
            onClick={() => router.push("/")}
          >
            <Home size={14} /> Login page
          </button>
          <button
            className="btn btn-primary"
            style={{ flex: 1, gap: 8 }}
            onClick={() => retry?.()}
          >
            <RotateCcw size={14} /> Try again
          </button>
        </div>
      </div>
    </div>
  );
}
