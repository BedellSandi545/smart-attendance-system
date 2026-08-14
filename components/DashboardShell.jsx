"use client";

/**
 * Sidebar + topbar chrome for the detail pages.
 *
 * The four dashboard index pages keep their own inline chrome (they carry a lot
 * of panel-specific state); this shell mirrors it exactly so navigating from a
 * table into a detail page never looks like a different application. Its nav
 * links route back to the dashboard with `?panel=<id>`.
 */

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { sendPasswordResetEmail } from "firebase/auth";
import { ChevronDown, KeyRound, LogOut, Menu, User } from "lucide-react";
import { auth } from "@/lib/firebase";
import { friendlyError } from "@/lib/errors";
import { NAV_BY_ROLE, ROLE_META } from "@/lib/nav";
import { signOutAndGoHome } from "@/hooks/useRoleGuard";
import { Avatar, Toast, useToast } from "@/components/ui";

export default function DashboardShell({
  role,
  user,
  activeId,
  title,
  subtitle,
  actions,
  sidebarExtras,
  children,
}) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { toast, showToast } = useToast();
  const meta = ROLE_META[role] || ROLE_META.student;
  const nav = NAV_BY_ROLE[role] || [];

  const sendReset = async () => {
    setMenuOpen(false);
    try {
      await sendPasswordResetEmail(auth, user.email);
      showToast(`Password reset link sent to ${user.email}.`);
    } catch (err) {
      showToast(friendlyError(err, "Could not send the reset email."), "error");
    }
  };

  return (
    <div
      style={{ display: "flex", minHeight: "100vh", background: "var(--bg)" }}
    >
      <div
        className={`sidebar-overlay ${sidebarOpen ? "active" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        {/* Brand */}
        <div
          style={{
            padding: "20px 16px",
            borderBottom: "1px solid var(--sidebar-border)",
          }}
        >
          <Link
            href={meta.home}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              textDecoration: "none",
            }}
          >
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `linear-gradient(135deg, ${meta.accent}, ${meta.accentDark})`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Image
                src="/LOGO-ULK.png"
                alt="ULK"
                width={36}
                height={36}
                style={{ objectFit: "contain" }}
              />
            </div>
            <div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  color: "#fff",
                  fontSize: 13,
                }}
              >
                ULK SSAS
              </div>
              <div style={{ fontSize: 11, color: "var(--sidebar-text)" }}>
                {meta.label}
              </div>
            </div>
          </Link>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: "12px 10px", overflowY: "auto" }}>
          {nav.map((item, i) => (
            <div key={item.id}>
              {i === 0 && <div className="section-label">Overview</div>}
              {item.section && (
                <div className="section-label">{item.section}</div>
              )}
              <Link
                href={`${meta.home}?panel=${item.id}`}
                className={`sidebar-nav-item ${activeId === item.id ? "active" : ""}`}
                onClick={() => setSidebarOpen(false)}
              >
                <item.Icon size={16} strokeWidth={1.8} />
                <span>{item.label}</span>
              </Link>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div
          style={{
            padding: "12px 10px",
            borderTop: "1px solid var(--sidebar-border)",
          }}
        >
          {sidebarExtras}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 12px",
              borderRadius: 10,
              background: "rgba(255,255,255,0.04)",
              marginBottom: 8,
            }}
          >
            <Avatar
              name={user?.name}
              size={36}
              from={meta.accent}
              to={meta.accentDark}
              textColor={meta.avatarText}
            />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#fff",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {user?.name || "—"}
              </div>
              <div style={{ fontSize: 11, color: "var(--sidebar-text)" }}>
                {meta.label}
              </div>
            </div>
          </div>
          <button
            className="btn btn-danger btn-full btn-sm"
            style={{ gap: 8 }}
            onClick={() => signOutAndGoHome(router)}
          >
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="main-content">
        <div
          style={{
            padding: "16px 24px",
            borderBottom: "1px solid var(--border)",
            background: "var(--surface)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            position: "sticky",
            top: 0,
            zIndex: 40,
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              minWidth: 0,
            }}
          >
            <button
              className="hamburger-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle navigation"
            >
              <Menu size={18} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 18,
                  fontWeight: 700,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {title}
              </h1>
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginTop: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {subtitle}
              </p>
            </div>
          </div>
          <div
            className="topbar-actions"
            style={{
              display: "flex",
              gap: 10,
              alignItems: "center",
              flexShrink: 0,
              flexWrap: "wrap",
              justifyContent: "flex-end",
            }}
          >
            {actions}

            {/* Profile menu */}
            <div style={{ position: "relative" }}>
              {menuOpen && (
                <div
                  style={{ position: "fixed", inset: 0, zIndex: 90 }}
                  onClick={() => setMenuOpen(false)}
                />
              )}
              <button
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Account menu"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  background: menuOpen ? "var(--surface-alt)" : "transparent",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: "7px 12px",
                  cursor: "pointer",
                  transition: "background 0.15s",
                }}
              >
                <Avatar
                  name={user?.name}
                  size={30}
                  from={meta.accent}
                  to={meta.accentDark}
                  textColor={meta.avatarText}
                />
                <div className="profile-name" style={{ textAlign: "left" }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {user?.name?.split(" ")[0]}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    {meta.label}
                  </div>
                </div>
                <ChevronDown
                  size={13}
                  color="var(--text-muted)"
                  style={{
                    transform: menuOpen ? "rotate(180deg)" : "none",
                    transition: "transform 0.2s",
                  }}
                />
              </button>

              {menuOpen && (
                <div
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 6px)",
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    padding: 8,
                    minWidth: 230,
                    boxShadow: "var(--shadow-lg)",
                    zIndex: 100,
                  }}
                >
                  <div
                    style={{
                      padding: "8px 12px 12px",
                      borderBottom: "1px solid var(--border)",
                      marginBottom: 6,
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {user?.name}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted)",
                        wordBreak: "break-all",
                      }}
                    >
                      {user?.email}
                    </div>
                  </div>

                  {[
                    {
                      Icon: User,
                      label: "My Profile",
                      action: () => {
                        setMenuOpen(false);
                        router.push(`${meta.home}?panel=profile`);
                      },
                    },
                    {
                      Icon: KeyRound,
                      label: "Change Password",
                      action: sendReset,
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      onClick={item.action}
                      style={menuItemStyle}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "var(--surface-alt)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                      }}
                    >
                      <item.Icon size={14} color="var(--text-muted)" />
                      {item.label}
                    </button>
                  ))}

                  <div
                    style={{
                      borderTop: "1px solid var(--border)",
                      marginTop: 6,
                      paddingTop: 6,
                    }}
                  >
                    <button
                      onClick={() => signOutAndGoHome(router)}
                      style={{ ...menuItemStyle, color: "var(--danger)" }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "var(--danger-bg)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                      }}
                    >
                      <LogOut size={14} /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="page-body">{children}</div>
      </div>

      <Toast toast={toast} />
    </div>
  );
}

const menuItemStyle = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "9px 12px",
  borderRadius: 8,
  border: "none",
  background: "transparent",
  cursor: "pointer",
  color: "var(--text)",
  fontSize: 13,
  textAlign: "left",
  transition: "background 0.15s",
};
