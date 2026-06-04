"use client";
import { useState } from "react";
import { auth, db } from "@/lib/firebase";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { ref, get } from "firebase/database";
import { useRouter } from "next/navigation";
import {
  CreditCard,
  BarChart2,
  ShieldCheck,
  Cloud,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  KeyRound,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForgot, setShowForgot] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetMsg, setResetMsg] = useState("");
  const [resetErr, setResetErr] = useState("");
  const [resetLoading, setResetLoading] = useState(false);

  /* ── Login ── */
  const handleLogin = async () => {
    setError("");
    setSuccess("");
    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const snap = await get(ref(db, `/Users/${cred.user.uid}/role`));
      if (!snap.exists()) {
        setError("Account not configured. Contact your system administrator.");
        setLoading(false);
        return;
      }
      const routes = {
        systemAdmin: "/dashboard/admin",
        hod: "/dashboard/hod",
        lecturer: "/dashboard/lecturer",
        student: "/dashboard/student",
      };
      const route = routes[snap.val()];
      if (route) {
        setSuccess("Login successful! Redirecting...");
        router.push(route);
      } else {
        setError("Unknown role. Contact your administrator.");
        setLoading(false);
      }
    } catch (err) {
      setLoading(false);
      const msgs = {
        "auth/user-not-found": "No account found with this email.",
        "auth/wrong-password": "Incorrect password. Please try again.",
        "auth/invalid-email": "Please enter a valid email address.",
        "auth/too-many-requests": "Too many attempts. Try again later.",
        "auth/invalid-credential": "Invalid email or password.",
      };
      setError(msgs[err.code] || "Login failed. Please try again.");
    }
  };

  /* ── Password reset ── */
  const handleReset = async () => {
    setResetErr("");
    setResetMsg("");
    if (!resetEmail) {
      setResetErr("Please enter your email address.");
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, resetEmail);
      setResetMsg("Reset link sent! Check your email inbox.");
    } catch {
      setResetErr(
        "Could not send reset email. Check the address and try again.",
      );
    } finally {
      setResetLoading(false);
    }
  };

  const pillItems = [
    { Icon: CreditCard, label: "RFID Scanning" },
    { Icon: BarChart2, label: "Live Reports" },
    { Icon: ShieldCheck, label: "Role-Based Access" },
    { Icon: Cloud, label: "Cloud Sync" },
  ];

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: "var(--bg)",
        fontFamily: "var(--font-body)",
      }}
    >
      {/* ── Left panel ── */}
      <div
        className="hidden lg:flex"
        style={{
          width: "44%",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "52px 56px",
          background: "var(--sidebar-bg)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Ambient blobs */}
        <div
          style={{
            position: "absolute",
            top: -100,
            right: -80,
            width: 320,
            height: 320,
            borderRadius: "50%",
            background: "var(--yellow)",
            opacity: 0.12,
            filter: "blur(90px)",
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -80,
            left: -60,
            width: 280,
            height: 280,
            borderRadius: "50%",
            background: "var(--cyan)",
            opacity: 0.1,
            filter: "blur(80px)",
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "45%",
            left: "25%",
            width: 200,
            height: 200,
            borderRadius: "50%",
            background: "var(--green)",
            opacity: 0.07,
            filter: "blur(70px)",
            pointerEvents: "none",
          }}
        />

        {/* Logo */}
        <div
          style={{
            position: "relative",
            zIndex: 1,
            display: "flex",
            alignItems: "center",
            gap: 14,
          }}
        >
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              background: "rgba(255,255,255,0.10)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <img
              src="/LOGO-ULK.png"
              alt="ULK"
              style={{ width: 34, height: 34, objectFit: "contain" }}
            />
          </div>
          <div>
            <div
              style={{
                color: "#fff",
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: 15,
                letterSpacing: "-0.2px",
              }}
            >
              ULK SSAS
            </div>
            <div
              style={{
                color: "var(--sidebar-text)",
                fontSize: 12,
                marginTop: 1,
              }}
            >
              Université Libre de Kigali
            </div>
          </div>
        </div>

        {/* Centre content */}
        <div style={{ position: "relative", zIndex: 1 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 20,
              background: "rgba(252,243,0,0.10)",
              border: "1px solid rgba(252,243,0,0.20)",
              marginBottom: 28,
              marginTop: 15,
            }}
          >
            <div
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: "var(--yellow)",
              }}
            />
            <span
              style={{
                fontSize: 12,
                color: "var(--yellow)",
                fontWeight: 500,
                letterSpacing: "0.3px",
              }}
            >
              Smart Attendance System
            </span>
          </div>

          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize: 42,
              fontWeight: 800,
              color: "#fff",
              lineHeight: 1.15,
              letterSpacing: "-1.5px",
              margin: 0,
            }}
          >
            Attendance,
            <br />
            <span style={{ color: "var(--cyan)" }}>automated.</span>
          </h1>

          <p
            style={{
              marginTop: 18,
              fontSize: 14,
              color: "var(--sidebar-text)",
              lineHeight: 1.7,
              maxWidth: 300,
            }}
          >
            RFID-powered tracking with real-time dashboards for every role in
            your institution.
          </p>

          {/* Feature pills */}
          <div
            style={{
              marginTop: 36,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            {pillItems.map(({ Icon, label }) => (
              <div
                key={label}
                style={{ display: "flex", alignItems: "center", gap: 12 }}
              >
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Icon size={16} color="var(--cyan)" />
                </div>
                <span
                  style={{
                    fontSize: 13,
                    color: "rgba(255,255,255,0.75)",
                    fontWeight: 500,
                  }}
                >
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom role chips */}
        <div
          style={{
            position: "relative",
            zIndex: 1,
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            marginTop: 15,
          }}
        >
          {["System Admin", "HOD", "Lecturer", "Student"].map((r) => (
            <span
              key={r}
              style={{
                padding: "4px 12px",
                borderRadius: 20,
                border: "1px solid rgba(255,255,255,0.10)",
                color: "rgba(255,255,255,0.45)",
                fontSize: 11,
                fontWeight: 500,
              }}
            >
              {r}
            </span>
          ))}
        </div>
      </div>

      {/* ── Right panel ── */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          padding: "48px 24px",
          background: "var(--bg)",
        }}
      >
        <div className="fade-in" style={{ width: "100%", maxWidth: 400 }}>
          {/* Mobile logo */}
          <div
            className="flex lg:hidden"
            style={{ alignItems: "center", gap: 12, marginBottom: 36 }}
          >
            <img
              src="/LOGO-ULK.png"
              alt="ULK"
              style={{ width: 36, height: 36, objectFit: "contain" }}
            />
            <div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  color: "var(--text)",
                  fontSize: 16,
                }}
              >
                ULK SSAS
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                Smart Attendance System
              </div>
            </div>
          </div>

          {/* Heading */}
          <div style={{ marginBottom: 32 }}>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 26,
                fontWeight: 800,
                color: "var(--text)",
                margin: 0,
                letterSpacing: "-0.5px",
              }}
            >
              Sign in
            </h2>
            <p
              style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 6 }}
            >
              Enter your credentials to access your dashboard
            </p>
          </div>

          {/* Alerts */}
          {error && (
            <div
              className="alert alert-error"
              style={{
                marginBottom: 20,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <ShieldCheck size={15} style={{ flexShrink: 0 }} /> {error}
            </div>
          )}
          {success && (
            <div
              className="alert alert-success"
              style={{
                marginBottom: 20,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <ShieldCheck size={15} style={{ flexShrink: 0 }} /> {success}
            </div>
          )}

          {/* Email field */}
          <div style={{ marginBottom: 16 }}>
            <label className="form-label">Email Address</label>
            <input
              type="email"
              className="form-input"
              placeholder="you@ulk.ac.rw"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLogin()}
              autoComplete="email"
            />
          </div>

          {/* Password field */}
          <div style={{ marginBottom: 12 }}>
            <label className="form-label">Password</label>
            <div style={{ position: "relative" }}>
              <input
                type={showPassword ? "text" : "password"}
                className="form-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                autoComplete="current-password"
                style={{ paddingRight: 44 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                style={{
                  position: "absolute",
                  right: 13,
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--text-muted)",
                  display: "flex",
                  alignItems: "center",
                  padding: 0,
                }}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Forgot password */}
          <div style={{ textAlign: "right", marginBottom: 24 }}>
            <button
              onClick={() => {
                setShowForgot(true);
                setResetEmail(email);
                setResetMsg("");
                setResetErr("");
              }}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                fontSize: 13,
                color: "var(--cyan)",
                fontWeight: 500,
              }}
            >
              Forgot password?
            </button>
          </div>

          {/* Sign in button */}
          <button
            className="btn btn-primary btn-lg btn-full"
            onClick={handleLogin}
            disabled={loading}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Signing in...
              </>
            ) : (
              <>
                Sign In <ArrowRight size={15} />
              </>
            )}
          </button>

          {/* Divider */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              margin: "28px 0 0",
            }}
          >
            <div style={{ flex: 1, height: 1, background: "var(--border)" }} />
            <span
              style={{
                fontSize: 11,
                color: "var(--text-muted)",
                whiteSpace: "nowrap",
              }}
            >
              No account? Contact your administrator
            </span>
            <div style={{ flex: 1, height: 1, background: "var(--border)" }} />
          </div>
        </div>
      </div>

      {/* ── Forgot Password Modal ── */}
      {showForgot && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setShowForgot(false)}
        >
          <div className="modal" style={{ maxWidth: 420 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                marginBottom: 6,
              }}
            >
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: "var(--cyan-bg)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <KeyRound size={18} color="var(--cyan)" />
              </div>
              <div>
                <h3
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 18,
                    fontWeight: 700,
                    margin: 0,
                  }}
                >
                  Reset Password
                </h3>
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  We&apos;ll send a link to your email
                </p>
              </div>
            </div>

            <div style={{ margin: "20px 0" }}>
              <label className="form-label">Email Address</label>
              <input
                type="email"
                className="form-input"
                placeholder="you@ulk.ac.rw"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleReset()}
                autoFocus
              />
            </div>

            {resetErr && (
              <div className="alert alert-error" style={{ marginBottom: 16 }}>
                ⚠ {resetErr}
              </div>
            )}
            {resetMsg && (
              <div className="alert alert-success" style={{ marginBottom: 16 }}>
                ✓ {resetMsg}
              </div>
            )}

            <div style={{ display: "flex", gap: 10 }}>
              <button
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setShowForgot(false)}
              >
                Cancel
              </button>
              <button
                className="btn btn-cyan"
                style={{ flex: 2 }}
                onClick={handleReset}
                disabled={resetLoading}
              >
                {resetLoading ? (
                  <>
                    <span className="spinner" /> Sending...
                  </>
                ) : (
                  "Send Reset Link"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
