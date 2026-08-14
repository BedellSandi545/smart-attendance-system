"use client";

/**
 * Presentational building blocks shared by the dashboards and the detail pages.
 * Everything here uses the existing CSS custom properties in globals.css — no
 * new colours are introduced.
 */

import { useCallback, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Info,
  Loader2,
  XCircle,
} from "lucide-react";
import { pctColor } from "@/lib/attendance";

/* ── Status badges ─────────────────────────────────────────── */

export function StatusBadge({ status }) {
  const map = {
    pending: { cls: "badge-yellow", label: "Pending" },
    active: { cls: "badge-green", label: "Active" },
    ended: { cls: "badge-gray", label: "Ended" },
  };
  const s = map[status] || { cls: "badge-gray", label: status || "Unknown" };
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
}

export function EligibilityBadge({ eligible }) {
  return (
    <span className={`badge ${eligible ? "badge-green" : "badge-red"}`}>
      {eligible ? "Eligible" : "Ineligible"}
    </span>
  );
}

export function PresenceBadge({ present }) {
  return (
    <span className={`badge ${present ? "badge-green" : "badge-red"}`}>
      {present ? "Present" : "Absent"}
    </span>
  );
}

/* ── Attendance visuals ────────────────────────────────────── */

export function PctBar({ pct, showLabel = true }) {
  const value = Math.max(0, Math.min(100, Math.round(pct || 0)));
  const color = pctColor(value);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div
        style={{
          flex: 1,
          height: 6,
          background: "var(--surface-alt)",
          borderRadius: 99,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${value}%`,
            background: color,
            borderRadius: 99,
            transition: "width 0.5s ease",
          }}
        />
      </div>
      {showLabel && (
        <span style={{ fontSize: 12, fontWeight: 700, color, minWidth: 36 }}>
          {value}%
        </span>
      )}
    </div>
  );
}

export function AttendanceRing({ pct, size = 72 }) {
  const value = Math.max(0, Math.min(100, Math.round(pct || 0)));
  const r = size / 2 - 8;
  const circ = 2 * Math.PI * r;
  const fill = (value / 100) * circ;
  const color = pctColor(value);
  return (
    <div
      style={{ position: "relative", width: size, height: size, flexShrink: 0 }}
    >
      <svg
        width={size}
        height={size}
        style={{ transform: "rotate(-90deg)", position: "absolute", inset: 0 }}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth={5}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={5}
          strokeDasharray={`${fill} ${circ}`}
          strokeLinecap="round"
          style={{ transition: "stroke-dasharray 0.7s ease" }}
        />
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <span
          style={{
            fontSize: size / 5,
            fontWeight: 800,
            color,
            fontFamily: "var(--font-display)",
            lineHeight: 1,
          }}
        >
          {value}%
        </span>
      </div>
    </div>
  );
}

/* ── Stats ─────────────────────────────────────────────────── */

export function StatCard({ label, value, Icon, color, bg }) {
  return (
    <div
      className="stat-card"
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 12,
            color: "var(--text-muted)",
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.5px",
          }}
        >
          {label}
        </span>
        {Icon && (
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              background: bg || "var(--surface-alt)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Icon size={16} color={color} strokeWidth={2} />
          </div>
        )}
      </div>
      <div
        style={{
          fontFamily: "var(--font-display)",
          fontSize: 32,
          fontWeight: 800,
          color,
          lineHeight: 1,
        }}
      >
        {value}
      </div>
    </div>
  );
}

export function StatGrid({ columns = 4, children }) {
  return (
    <div className={`stat-grid stat-grid-${columns}`} style={{ marginBottom: 24 }}>
      {children}
    </div>
  );
}

/* ── Detail field tiles ────────────────────────────────────── */

export function Field({ label, value, accent, mono, span }) {
  return (
    <div
      style={{
        padding: "11px 14px",
        background: accent ? `var(--${accent}-bg)` : "var(--surface-alt)",
        border: accent ? `1px solid var(--${accent}-light)` : "1px solid transparent",
        borderRadius: 9,
        gridColumn: span ? "1/-1" : undefined,
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontSize: 10,
          color: accent ? `var(--${accent}-dark)` : "var(--text-muted)",
          textTransform: "uppercase",
          letterSpacing: "0.5px",
          marginBottom: 4,
          fontWeight: 700,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 14,
          fontWeight: 600,
          color: accent ? `var(--${accent}-dark)` : "var(--text)",
          fontFamily: mono ? "monospace" : "inherit",
          letterSpacing: mono ? 1 : undefined,
          wordBreak: "break-word",
        }}
      >
        {value ?? "—"}
      </div>
    </div>
  );
}

export function FieldGrid({ children, columns = 2 }) {
  return (
    <div className={`field-grid field-grid-${columns}`}>{children}</div>
  );
}

/* ── Card with a header row ────────────────────────────────── */

export function SectionCard({ title, subtitle, actions, children, padded = true }) {
  return (
    <div className="card" style={{ marginBottom: 20, overflow: "hidden" }}>
      {(title || actions) && (
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 15,
                fontWeight: 700,
                margin: 0,
              }}
            >
              {title}
            </h3>
            {subtitle && (
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginTop: 2,
                }}
              >
                {subtitle}
              </p>
            )}
          </div>
          {actions && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {actions}
            </div>
          )}
        </div>
      )}
      <div style={{ padding: padded ? 20 : 0 }}>{children}</div>
    </div>
  );
}

/* ── States ────────────────────────────────────────────────── */

export function LoadingScreen({ message = "Loading...", color = "var(--cyan)" }) {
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
      <div style={{ textAlign: "center" }}>
        <Loader2
          size={32}
          color={color}
          style={{
            margin: "0 auto 12px",
            animation: "spin 0.7s linear infinite",
            display: "block",
          }}
        />
        <p style={{ color: "var(--text-muted)", fontSize: 14 }}>{message}</p>
      </div>
    </div>
  );
}

export function InlineLoading({ message = "Loading..." }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        padding: 48,
        color: "var(--text-muted)",
        fontSize: 13,
      }}
    >
      <Loader2 size={16} style={{ animation: "spin 0.7s linear infinite" }} />
      {message}
    </div>
  );
}

export function EmptyState({ Icon, title, message, action, tone = "cyan" }) {
  return (
    <div style={{ textAlign: "center", padding: "56px 24px" }}>
      {Icon && (
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: "50%",
            background: `var(--${tone}-bg)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 18px",
          }}
        >
          <Icon size={28} color={`var(--${tone})`} strokeWidth={1.5} />
        </div>
      )}
      {title && (
        <h3
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 17,
            fontWeight: 700,
            marginBottom: 8,
          }}
        >
          {title}
        </h3>
      )}
      {message && (
        <p
          style={{
            color: "var(--text-muted)",
            fontSize: 14,
            maxWidth: 420,
            margin: "0 auto",
          }}
        >
          {message}
        </p>
      )}
      {action && <div style={{ marginTop: 20 }}>{action}</div>}
    </div>
  );
}

/** Full-page failure (permission denied, record missing, listener error). */
export function ErrorScreen({ title, message, actionLabel, onAction }) {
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
        style={{ padding: 32, maxWidth: 460, textAlign: "center" }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: "50%",
            background: "var(--danger-bg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 18px",
          }}
        >
          <AlertTriangle size={26} color="var(--danger)" />
        </div>
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 19,
            fontWeight: 700,
            marginBottom: 8,
          }}
        >
          {title || "Something went wrong"}
        </h2>
        <p
          style={{
            fontSize: 14,
            color: "var(--text-muted)",
            lineHeight: 1.6,
            marginBottom: 22,
          }}
        >
          {message}
        </p>
        {onAction && (
          <button className="btn btn-primary" onClick={onAction}>
            {actionLabel || "Try again"}
          </button>
        )}
      </div>
    </div>
  );
}

/** Dismissible banner for a non-fatal error inside a panel. */
export function ErrorBanner({ message, onRetry, onDismiss }) {
  if (!message) return null;
  return (
    <div
      className="alert alert-error"
      style={{ marginBottom: 16, alignItems: "center" }}
    >
      <AlertTriangle size={16} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1 }}>{message}</span>
      {onRetry && (
        <button
          className="btn btn-ghost btn-sm"
          style={{ flexShrink: 0 }}
          onClick={onRetry}
        >
          Retry
        </button>
      )}
      {onDismiss && (
        <button
          className="btn btn-ghost btn-sm"
          style={{ flexShrink: 0 }}
          onClick={onDismiss}
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

/* ── Toasts ────────────────────────────────────────────────── */

export function useToast() {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const showToast = useCallback((msg, type = "success") => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ msg, type });
    timerRef.current = setTimeout(() => setToast(null), 4500);
  }, []);

  return { toast, showToast, dismissToast: () => setToast(null) };
}

export function Toast({ toast }) {
  if (!toast) return null;
  const Icon =
    toast.type === "success"
      ? CheckCircle2
      : toast.type === "info"
        ? Info
        : toast.type === "warning"
          ? AlertTriangle
          : XCircle;
  return (
    <div
      className={`toast toast-${toast.type}`}
      role="status"
      aria-live="polite"
      style={{ display: "flex", alignItems: "center", gap: 10 }}
    >
      <Icon size={16} style={{ flexShrink: 0 }} />
      {toast.msg}
    </div>
  );
}

/* ── Modal + confirm ───────────────────────────────────────── */

export function Modal({ title, subtitle, onClose, maxWidth = 520, children }) {
  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div className="modal" style={{ maxWidth }}>
        {(title || onClose) && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 12,
              marginBottom: 20,
            }}
          >
            <div>
              <h3
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 19,
                  fontWeight: 700,
                  margin: 0,
                }}
              >
                {title}
              </h3>
              {subtitle && (
                <p
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 4,
                  }}
                >
                  {subtitle}
                </p>
              )}
            </div>
            {onClose && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={onClose}
                aria-label="Close"
              >
                ✕
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ dialog, onClose }) {
  if (!dialog) return null;
  const danger = dialog.danger !== false;
  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal" style={{ maxWidth: 430 }}>
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 14,
            marginBottom: 22,
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: danger ? "var(--danger-bg)" : "var(--cyan-bg)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <AlertTriangle
              size={21}
              color={danger ? "var(--danger)" : "var(--cyan)"}
            />
          </div>
          <div>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 17,
                fontWeight: 700,
                margin: 0,
              }}
            >
              {dialog.title || "Confirm action"}
            </h3>
            <p
              style={{
                fontSize: 13.5,
                color: "var(--text-muted)",
                marginTop: 6,
                lineHeight: 1.6,
              }}
            >
              {dialog.message}
            </p>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onClose}>
            Cancel
          </button>
          <button
            className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            style={{ flex: 1 }}
            onClick={() => {
              onClose();
              dialog.onConfirm?.();
            }}
          >
            {dialog.confirmLabel || "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Back link used at the top of every detail page ────────── */

export function BackLink({ label, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: "none",
        border: "none",
        cursor: "pointer",
        color: "var(--text-muted)",
        fontSize: 13,
        fontWeight: 500,
        padding: 0,
        marginBottom: 16,
      }}
    >
      <ChevronLeft size={15} /> {label}
    </button>
  );
}

/* ── Avatar ────────────────────────────────────────────────── */

export function Avatar({ name, size = 40, from = "var(--cyan)", to = "var(--cyan-dark)", textColor = "#fff" }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: `linear-gradient(135deg, ${from}, ${to})`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 800,
        fontSize: size / 2.6,
        color: textColor,
        flexShrink: 0,
      }}
    >
      {name?.[0]?.toUpperCase() || "?"}
    </div>
  );
}
