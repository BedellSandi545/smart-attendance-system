"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function NotFound() {
  const router = useRouter();
  const [count, setCount] = useState(10);

  useEffect(() => {
    const t = setInterval(() => setCount((c) => c - 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (count <= 0) router.push("/");
  }, [count, router]);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        fontFamily: "var(--font-display, 'Inter', sans-serif)",
      }}
    >
      {/* Ambient blobs */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          overflow: "hidden",
          pointerEvents: "none",
          zIndex: 0,
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "10%",
            left: "15%",
            width: 400,
            height: 400,
            borderRadius: "50%",
            background: "var(--cyan)",
            opacity: 0.06,
            filter: "blur(100px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "15%",
            right: "10%",
            width: 320,
            height: 320,
            borderRadius: "50%",
            background: "var(--green)",
            opacity: 0.05,
            filter: "blur(80px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "40%",
            right: "30%",
            width: 200,
            height: 200,
            borderRadius: "50%",
            background: "var(--yellow)",
            opacity: 0.04,
            filter: "blur(60px)",
          }}
        />
      </div>

      <div
        style={{
          position: "relative",
          zIndex: 1,
          textAlign: "center",
          maxWidth: 560,
        }}
      >
        {/* Logo */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            marginBottom: 32,
          }}
        >
          <div
            style={{
              width: 80,
              height: 80,
              borderRadius: 20,
              background:
                "linear-gradient(135deg, var(--surface), var(--surface-alt))",
              border: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
            }}
          >
            <Image
              src="/LOGO-ULK.png"
              alt="ULK"
              width={56}
              height={56}
              style={{ objectFit: "contain" }}
            />
          </div>
        </div>

        {/* 404 display */}
        <div style={{ position: "relative", marginBottom: 24 }}>
          <div
            style={{
              fontFamily: "var(--font-display, 'Inter', sans-serif)",
              fontSize: "clamp(80px, 18vw, 160px)",
              fontWeight: 900,
              lineHeight: 1,
              background:
                "linear-gradient(135deg, var(--cyan) 0%, var(--green) 50%, var(--yellow) 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              letterSpacing: "-4px",
              userSelect: "none",
            }}
          >
            404
          </div>
          {/* Decorative line */}
          <div
            style={{
              display: "flex",
              gap: 6,
              justifyContent: "center",
              marginTop: -8,
            }}
          >
            <div
              style={{
                height: 3,
                width: 60,
                borderRadius: 99,
                background: "var(--cyan)",
              }}
            />
            <div
              style={{
                height: 3,
                width: 30,
                borderRadius: 99,
                background: "var(--green)",
              }}
            />
            <div
              style={{
                height: 3,
                width: 20,
                borderRadius: 99,
                background: "var(--yellow)",
              }}
            />
          </div>
        </div>

        {/* Message */}
        <div style={{ marginBottom: 32 }}>
          <h1
            style={{
              fontSize: 28,
              fontWeight: 800,
              marginBottom: 12,
              color: "var(--text)",
              fontFamily: "var(--font-display, 'Inter', sans-serif)",
            }}
          >
            Page Not Found
          </h1>
          <p
            style={{
              fontSize: 15,
              color: "var(--text-muted)",
              lineHeight: 1.7,
              marginBottom: 8,
            }}
          >
            The page you&apos;re looking for doesn&apos;t exist or has been
            moved.
          </p>
          <p style={{ fontSize: 13, color: "var(--text-faint)" }}>
            Redirecting to home in{" "}
            <span style={{ fontWeight: 700, color: "var(--cyan)" }}>
              {count}
            </span>{" "}
            second{count !== 1 ? "s" : ""}...
          </p>
        </div>

        {/* Progress bar */}
        <div
          style={{
            width: "100%",
            height: 4,
            background: "var(--surface-alt)",
            borderRadius: 99,
            marginBottom: 32,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${(count / 10) * 100}%`,
              background: "linear-gradient(90deg, var(--cyan), var(--green))",
              borderRadius: 99,
              transition: "width 1s linear",
            }}
          />
        </div>

        {/* Action buttons */}
        <div
          style={{
            display: "flex",
            gap: 12,
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          <button
            onClick={() => router.push("/")}
            style={{
              padding: "12px 28px",
              borderRadius: 10,
              border: "none",
              cursor: "pointer",
              background:
                "linear-gradient(135deg, var(--cyan), var(--cyan-dark))",
              color: "#fff",
              fontWeight: 700,
              fontSize: 14,
              boxShadow: "0 4px 16px rgba(72,202,228,0.3)",
              transition: "transform 0.15s, box-shadow 0.15s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "translateY(-2px)";
              e.currentTarget.style.boxShadow =
                "0 8px 24px rgba(72,202,228,0.4)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow =
                "0 4px 16px rgba(72,202,228,0.3)";
            }}
          >
            ← Go to Home
          </button>
          <button
            onClick={() => router.back()}
            style={{
              padding: "12px 28px",
              borderRadius: 10,
              cursor: "pointer",
              background: "transparent",
              border: "1px solid var(--border)",
              color: "var(--text)",
              fontWeight: 600,
              fontSize: 14,
              transition: "background 0.15s, border-color 0.15s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--surface-alt)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
            }}
          >
            Go Back
          </button>
        </div>

        {/* Footer note */}
        <div
          style={{
            marginTop: 48,
            paddingTop: 24,
            borderTop: "1px solid var(--border)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginBottom: 6,
            }}
          >
            <Image
              src="/LOGO-ULK.png"
              alt="ULK"
              width={20}
              height={20}
              style={{ objectFit: "contain" }}
            />
            <span
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "var(--text-muted)",
              }}
            >
              ULK Smart Student Attendance System
            </span>
          </div>
          <p style={{ fontSize: 12, color: "var(--text-faint)" }}>
            If you believe this is an error, contact your system administrator.
          </p>
        </div>
      </div>
    </div>
  );
}
