"use client";
import { Suspense, useState } from "react";
import Image from "next/image";
import { auth, db, secondaryAuth } from "@/lib/firebase";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import { ref, get } from "firebase/database";
import { useRouter, useSearchParams } from "next/navigation";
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
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { friendlyError } from "@/lib/errors";

const ROUTES = {
  systemAdmin: "/dashboard/admin",
  hod: "/dashboard/hod",
  lecturer: "/dashboard/lecturer",
  student: "/dashboard/student",
};

/** Explanations for redirects sent here by the dashboard auth guards. */
const REDIRECT_REASONS = {
  deactivated:
    "Your account has been deactivated. Please contact your system administrator.",
  "no-profile":
    "Your account is not fully configured yet. Please contact your system administrator.",
};

export default function LoginPageRoute() {
  // useSearchParams() needs a Suspense boundary during prerendering.
  return (
    <Suspense fallback={<div className="login-page" />}>
      <LoginPage />
    </Suspense>
  );
}

function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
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

  /* A dashboard guard may have bounced the user back here — say why. */
  const redirectNotice = REDIRECT_REASONS[searchParams.get("reason")] || "";
  const visibleError = error || redirectNotice;

  /* ── Login ── */
  const handleLogin = async () => {
    setError("");
    setSuccess("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password,
      );

      const snap = await get(ref(db, `/Users/${cred.user.uid}`));
      if (!snap.exists()) {
        await signOut(auth);
        throw new Error(
          "Account not configured. Contact your system administrator.",
        );
      }

      const profile = snap.val();

      if (profile.active === false) {
        await signOut(auth);
        throw new Error(REDIRECT_REASONS.deactivated);
      }

      const route = ROUTES[profile.role];
      if (!route) {
        await signOut(auth);
        throw new Error(
          "Your account has no valid role assigned. Contact your administrator.",
        );
      }

      setSuccess("Login successful! Redirecting...");
      router.push(route);
    } catch (err) {
      setLoading(false);
      setError(friendlyError(err, "Login failed. Please try again."));
    }
  };

  /* ── Password reset ── */
  const handleReset = async () => {
    setResetErr("");
    setResetMsg("");

    if (!resetEmail.trim()) {
      setResetErr("Please enter your email address.");
      return;
    }

    setResetLoading(true);
    try {
      // Uses the secondary app so an in-flight reset never disturbs a session.
      await sendPasswordResetEmail(secondaryAuth, resetEmail.trim());
      setResetMsg("Reset link sent! Check your email inbox.");
    } catch (err) {
      setResetErr(
        friendlyError(
          err,
          "Could not send the reset email. Check the address and try again.",
        ),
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
    <div className="login-page">
      {/* ── Left panel ── */}
      <div className="login-aside hidden lg:flex">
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
            flexShrink: 0,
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
            <Image
              src="/LOGO-ULK.png"
              alt="ULK"
              width={34}
              height={34}
              priority
              style={{ objectFit: "contain" }}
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
        <div style={{ position: "relative", zIndex: 1, minHeight: 0 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "5px 13px",
              borderRadius: 20,
              background: "rgba(252,243,0,0.10)",
              border: "1px solid rgba(252,243,0,0.20)",
              marginBottom: "clamp(12px, 2.4vh, 26px)",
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

          <h1 className="login-headline">
            Attendance,
            <br />
            <span style={{ color: "var(--cyan)" }}>automated.</span>
          </h1>

          <p className="login-blurb">
            RFID-powered tracking with real-time dashboards for every role in
            your institution.
          </p>

          {/* Feature pills */}
          <div className="login-pills">
            {pillItems.map(({ Icon, label }) => (
              <div
                key={label}
                style={{ display: "flex", alignItems: "center", gap: 12 }}
              >
                <div className="login-pill-icon">
                  <Icon size={15} color="var(--cyan)" />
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
            flexShrink: 0,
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
      <div className="login-main">
        <div className="fade-in login-card">
          {/* Mobile logo */}
          <div
            className="flex lg:hidden"
            style={{
              alignItems: "center",
              gap: 12,
              marginBottom: "clamp(16px, 3vh, 32px)",
            }}
          >
            <Image
              src="/LOGO-ULK.png"
              alt="ULK"
              width={36}
              height={36}
              style={{ objectFit: "contain" }}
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
          <div className="login-heading-block">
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
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 6 }}>
              Enter your credentials to access your dashboard
            </p>
          </div>

          {/* Alerts */}
          {visibleError && (
            <div
              className="alert alert-error"
              role="alert"
              style={{ marginBottom: 16, alignItems: "center" }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />{" "}
              {visibleError}
            </div>
          )}
          {success && (
            <div
              className="alert alert-success"
              role="status"
              style={{ marginBottom: 16, alignItems: "center" }}
            >
              <CheckCircle2 size={15} style={{ flexShrink: 0 }} /> {success}
            </div>
          )}

          {/* Email field */}
          <div className="login-field">
            <label className="form-label" htmlFor="login-email">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              className="form-input"
              placeholder="you@ulk.ac.rw"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLogin()}
              autoComplete="email"
              disabled={loading}
            />
          </div>

          {/* Password field */}
          <div style={{ marginBottom: 10 }}>
            <label className="form-label" htmlFor="login-password">
              Password
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                className="form-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                autoComplete="current-password"
                disabled={loading}
                style={{ paddingRight: 44 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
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
          <div
            style={{
              textAlign: "right",
              marginBottom: "clamp(12px, 2.2vh, 22px)",
            }}
          >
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
                <Loader2
                  size={16}
                  style={{ animation: "spin 0.7s linear infinite" }}
                />{" "}
                Signing in...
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
              marginTop: "clamp(14px, 2.8vh, 28px)",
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
              <label className="form-label" htmlFor="reset-email">
                Email Address
              </label>
              <input
                id="reset-email"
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
                <AlertTriangle size={15} style={{ flexShrink: 0 }} /> {resetErr}
              </div>
            )}
            {resetMsg && (
              <div className="alert alert-success" style={{ marginBottom: 16 }}>
                <CheckCircle2 size={15} style={{ flexShrink: 0 }} /> {resetMsg}
              </div>
            )}

            <div style={{ display: "flex", gap: 10 }}>
              <button
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setShowForgot(false)}
              >
                Close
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
