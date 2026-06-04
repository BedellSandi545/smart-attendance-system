"use client";
import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import {
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
} from "firebase/auth";
import { ref, get, onValue, set } from "firebase/database";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  PlusCircle,
  User,
  LogOut,
  CreditCard,
  TrendingUp,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  ChevronRight,
  GraduationCap,
  AlertTriangle,
  ShieldCheck,
  KeyRound,
  Mail,
  Phone,
  Building2,
  Loader2,
  RefreshCw,
  Activity,
  ChevronDown,
  Menu,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  ReferenceLine,
} from "recharts";

// ── Nav items ──────────────────────────────────────────────
const NAV = [
  { id: "overview", Icon: LayoutDashboard, label: "Dashboard" },
  { id: "courses", Icon: BookOpen, label: "My Courses", section: "Academic" },
  { id: "enroll", Icon: PlusCircle, label: "Enroll in Course" },
  { id: "profile", Icon: User, label: "My Profile", section: "Account" },
];

// ── Helpers ────────────────────────────────────────────────
function pctColor(pct) {
  if (pct >= 75) return "var(--green)";
  if (pct >= 50) return "var(--yellow-dark)";
  return "var(--danger)";
}

function StatusBadge({ status }) {
  const map = {
    pending: { cls: "badge-yellow", label: "Pending" },
    active: { cls: "badge-green", label: "Active" },
    ended: { cls: "badge-gray", label: "Ended" },
  };
  const s = map[status] || { cls: "badge-gray", label: status || "Unknown" };
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
}

// Circular progress ring
function AttendanceRing({ pct }) {
  const r = 28;
  const circ = 2 * Math.PI * r;
  const fill = (pct / 100) * circ;
  const color = pctColor(pct);
  return (
    <div style={{ position: "relative", width: 72, height: 72, flexShrink: 0 }}>
      <svg
        width={72}
        height={72}
        style={{
          transform: "rotate(-90deg)",
          position: "absolute",
          top: 0,
          left: 0,
        }}
      >
        <circle
          cx={36}
          cy={36}
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth={5}
        />
        <circle
          cx={36}
          cy={36}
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
          flexDirection: "column",
        }}
      >
        <span
          style={{
            fontSize: 13,
            fontWeight: 800,
            color,
            fontFamily: "var(--font-display)",
            lineHeight: 1,
          }}
        >
          {pct}%
        </span>
      </div>
    </div>
  );
}

export default function StudentDashboard() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Data
  const [courses, setCourses] = useState({});
  const [enrollments, setEnrollments] = useState({}); // keyed by courseId

  // UI
  const [activePanel, setActivePanel] = useState("overview");
  const [toast, setToast] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [enrollKey, setEnrollKey] = useState("");
  const [showProfile, setShowProfile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Password reset
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  // ── Auth guard ────────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push("/");
        return;
      }
      const snap = await get(ref(db, `/Users/${user.uid}`));
      if (!snap.exists() || snap.val().role !== "student") {
        router.push("/");
        return;
      }
      setCurrentUser({ uid: user.uid, ...snap.val() });
      setAuthLoading(false);
    });
    return () => unsub();
  }, [router]);

  // ── Real-time data ─────────────────────────────────────────
  useEffect(() => {
    if (authLoading || !currentUser) return;

    const studentId = currentUser.studentId;
    const dept = currentUser.department;

    // Courses filtered by student's department
    const unsubCourses = onValue(ref(db, "/Courses"), (snap) => {
      const all = snap.val() || {};
      const deptCourses = {};
      Object.entries(all).forEach(([id, c]) => {
        if (c.department === dept) deptCourses[id] = c;
      });
      setCourses(deptCourses);
    });

    // Enrollments for this student
    const unsubEnroll = onValue(ref(db, "/Enrollments"), (snap) => {
      const all = snap.val() || {};
      const mine = {};
      Object.entries(all).forEach(([courseId, students]) => {
        if (students[studentId]) mine[courseId] = students[studentId];
      });
      setEnrollments(mine);
    });

    return () => {
      unsubCourses();
      unsubEnroll();
    };
  }, [authLoading, currentUser]);

  // ── Toast ──────────────────────────────────────────────────
  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  // ── Derived ────────────────────────────────────────────────
  // Courses this student is enrolled in
  const enrolledCourseIds = Object.keys(enrollments);
  const enrolledCourses = enrolledCourseIds
    .map((id) => ({ id, course: courses[id], enroll: enrollments[id] }))
    .filter((e) => e.course); // guard for deleted courses

  const activeCourses = enrolledCourses.filter(
    (e) => e.course.status === "active",
  );
  const eligibleCount = enrolledCourses.filter(
    (e) => e.enroll.eligibleForExam !== false,
  ).length;
  const avgAttendance =
    enrolledCourses.length > 0
      ? Math.round(
          enrolledCourses.reduce(
            (a, e) => a + (e.enroll.attendancePercentage ?? 0),
            0,
          ) / enrolledCourses.length,
        )
      : 100;

  // ── Enroll in course ──────────────────────────────────────
  const handleEnroll = async () => {
    const key = enrollKey.trim().toUpperCase();
    if (!key) {
      showToast("Please enter an enrollment key.", "error");
      return;
    }

    setSubmitting(true);
    try {
      // Find matching course
      const matchEntry = Object.entries(courses).find(
        ([, c]) => c.enrollmentKey === key,
      );
      if (!matchEntry)
        throw new Error("Invalid enrollment key. Please check and try again.");

      const [courseId, course] = matchEntry;
      if (course.status === "ended")
        throw new Error(
          "This course has already ended and is no longer accepting enrollments.",
        );

      const studentId = currentUser.studentId;
      if (!studentId)
        throw new Error(
          "Your RFID card / Student ID is not set. Contact your administrator.",
        );

      // Check already enrolled
      const existingSnap = await get(
        ref(db, `/Enrollments/${courseId}/${studentId}`),
      );
      if (existingSnap.exists())
        throw new Error("You are already enrolled in this course.");

      // Enroll
      await set(ref(db, `/Enrollments/${courseId}/${studentId}`), {
        studentName: currentUser.name,
        studentId: studentId,
        enrolledAt: Date.now(),
        totalClasses: 0,
        attendedClasses: 0,
        attendancePercentage: 0,
        eligibleForExam: false,
        lastScan: "",
      });

      showToast(`Successfully enrolled in "${course.courseName}"!`);
      setEnrollKey("");
      setActivePanel("courses");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Password reset ────────────────────────────────────────
  const handlePasswordReset = async () => {
    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, currentUser.email);
      setResetSent(true);
      showToast("Password reset email sent! Check your inbox.");
    } catch (err) {
      showToast("Failed to send reset email. Try again.", "error");
    } finally {
      setResetLoading(false);
    }
  };

  // ── Logout ────────────────────────────────────────────────
  const handleLogout = async () => {
    await signOut(auth);
    router.push("/");
  };

  // ── Panel meta ────────────────────────────────────────────
  const panelTitles = {
    overview: {
      title: "Student Dashboard",
      sub: `Welcome back, ${currentUser?.name?.split(" ")[0] || "Student"}!`,
    },
    courses: {
      title: "My Courses",
      sub: "Your enrolled courses and attendance",
    },
    enroll: {
      title: "Enroll in Course",
      sub: "Use an enrollment key to join a course",
    },
    profile: { title: "My Profile", sub: "Your account information" },
  };
  const { title, sub } = panelTitles[activePanel] || {};

  // ── Loading ───────────────────────────────────────────────
  if (authLoading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--bg)",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <Loader2
            size={32}
            color="var(--cyan)"
            style={{
              margin: "0 auto 12px",
              animation: "spin 0.7s linear infinite",
              display: "block",
            }}
          />
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
            Loading your dashboard...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ display: "flex", minHeight: "100vh", background: "var(--bg)" }}
    >
      {/* ── Mobile sidebar overlay ── */}
      <div
        className={`sidebar-overlay ${sidebarOpen ? "active" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* ── Sidebar ── */}
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        {/* Brand */}
        <div
          style={{
            padding: "20px 16px",
            borderBottom: "1px solid var(--sidebar-border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background:
                  "linear-gradient(135deg, var(--cyan), var(--cyan-dark))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <img
                src="/LOGO-ULK.png"
                alt="ULK"
                style={{ width: 36, height: 36, objectFit: "contain" }}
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
                Student Portal
              </div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: "16px 10px", overflowY: "auto" }}>
          {NAV.map((item, i) => (
            <div key={item.id}>
              {item.section && (
                <div className="section-label">{item.section}</div>
              )}
              {i === 0 && <div className="section-label">Overview</div>}
              <button
                className={`sidebar-nav-item ${activePanel === item.id ? "active" : ""}`}
                style={{
                  width: "100%",
                  background: "none",
                  border:
                    activePanel === item.id
                      ? "1px solid rgba(72,202,228,0.22)"
                      : "1px solid transparent",
                  cursor: "pointer",
                }}
                onClick={() => {
                  setActivePanel(item.id);
                  setSidebarOpen(false);
                }}
              >
                <item.Icon size={16} strokeWidth={1.8} />
                <span>{item.label}</span>
              </button>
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
          {/* Student ID + RFID chips */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              background: "rgba(72,202,228,0.08)",
              border: "1px solid rgba(72,202,228,0.18)",
              marginBottom: 6,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 3,
              }}
            >
              <CreditCard size={13} color="var(--cyan-light)" />
              <span
                style={{
                  fontSize: 10,
                  color: "var(--sidebar-text)",
                  textTransform: "uppercase",
                  letterSpacing: "0.8px",
                  fontWeight: 600,
                }}
              >
                Student ID
              </span>
            </div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "var(--cyan-light)",
                fontFamily: "monospace",
                letterSpacing: 1.5,
              }}
            >
              {currentUser?.studentId || "Not assigned"}
            </div>
          </div>
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              background: "rgba(56,176,0,0.08)",
              border: "1px solid rgba(56,176,0,0.18)",
              marginBottom: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 3,
              }}
            >
              <CreditCard size={13} color="var(--green-light)" />
              <span
                style={{
                  fontSize: 10,
                  color: "var(--sidebar-text)",
                  textTransform: "uppercase",
                  letterSpacing: "0.8px",
                  fontWeight: 600,
                }}
              >
                RFID Card UID
              </span>
            </div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "var(--green-light)",
                fontFamily: "monospace",
                letterSpacing: 1.5,
              }}
            >
              {currentUser?.rfidUid || "Not assigned"}
            </div>
          </div>

          {/* User card */}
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
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background:
                  "linear-gradient(135deg, var(--cyan), var(--cyan-dark))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: 14,
                color: "#fff",
                flexShrink: 0,
              }}
            >
              {currentUser?.name?.[0]?.toUpperCase() || "S"}
            </div>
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
                {currentUser?.name}
              </div>
              <div style={{ fontSize: 11, color: "var(--sidebar-text)" }}>
                Year {currentUser?.year || "1"} · {currentUser?.department}
              </div>
            </div>
          </div>

          <button
            className="btn btn-danger btn-full btn-sm"
            style={{ gap: 8 }}
            onClick={handleLogout}
          >
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </aside>

      {/* ── Main ── */}
      <div className="main-content">
        {/* Topbar */}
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
                }}
              >
                {sub}
              </p>
            </div>
          </div>
          <div
            className="topbar-actions"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexShrink: 0,
            }}
          >
            {activePanel === "enroll" && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 12,
                  color: "var(--cyan-dark)",
                  background: "var(--cyan-bg)",
                  border: "1px solid var(--cyan-light)",
                  padding: "7px 14px",
                  borderRadius: 99,
                }}
              >
                <KeyRound size={13} />
                Ask your lecturer or HOD for the enrollment key
              </div>
            )}
            {activePanel === "overview" && (
              <button
                className="btn btn-cyan btn-sm"
                style={{ gap: 7 }}
                onClick={() => setActivePanel("enroll")}
              >
                <PlusCircle size={14} /> Enroll in a Course
              </button>
            )}
            {/* Profile dropdown */}
            <div style={{ position: "relative" }}>
              <button
                onClick={() => setShowProfile((v) => !v)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  background: showProfile
                    ? "var(--surface-alt)"
                    : "transparent",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: "7px 14px",
                  cursor: "pointer",
                  transition: "background 0.15s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "var(--surface-alt)";
                }}
                onMouseLeave={(e) => {
                  if (!showProfile)
                    e.currentTarget.style.background = "transparent";
                }}
              >
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    background:
                      "linear-gradient(135deg, var(--cyan), var(--cyan-dark))",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: 13,
                    color: "#fff",
                  }}
                >
                  {currentUser?.name?.[0]?.toUpperCase() || "S"}
                </div>
                <div style={{ textAlign: "left" }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: "var(--text)",
                    }}
                  >
                    {currentUser?.name?.split(" ")[0]}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    Student
                  </div>
                </div>
                <ChevronDown
                  size={14}
                  color="var(--text-muted)"
                  style={{
                    transform: showProfile ? "rotate(180deg)" : "none",
                    transition: "transform 0.2s",
                  }}
                />
              </button>
              {showProfile && (
                <div
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 6px)",
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    padding: 8,
                    minWidth: 220,
                    boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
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
                      {currentUser?.name}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {currentUser?.email}
                    </div>
                  </div>
                  {[
                    {
                      Icon: User,
                      label: "My Profile",
                      action: () => {
                        setActivePanel("profile");
                        setShowProfile(false);
                      },
                    },
                    {
                      Icon: KeyRound,
                      label: "Change Password",
                      action: () => {
                        handlePasswordReset();
                        setShowProfile(false);
                      },
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      onClick={item.action}
                      style={{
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
                      }}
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
                      onClick={() => {
                        signOut(auth);
                        router.push("/");
                      }}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "9px 12px",
                        borderRadius: 8,
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        color: "var(--danger)",
                        fontSize: 13,
                        textAlign: "left",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "var(--danger-bg)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                      }}
                    >
                      <LogOut size={14} />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div style={{ padding: 32, flex: 1 }}>
          {/* ════════════════════════ OVERVIEW ════════════════════════ */}
          {activePanel === "overview" && (
            <div className="fade-in">
              {/* Stats row */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: 16,
                  marginBottom: 28,
                }}
              >
                {[
                  {
                    label: "Enrolled Courses",
                    value: enrolledCourses.length,
                    Icon: BookOpen,
                    color: "var(--cyan)",
                    bg: "var(--cyan-bg)",
                  },
                  {
                    label: "Active Courses",
                    value: activeCourses.length,
                    Icon: Activity,
                    color: "var(--green)",
                    bg: "var(--green-bg)",
                  },
                  {
                    label: "Avg Attendance",
                    value: `${avgAttendance}%`,
                    Icon: TrendingUp,
                    color: pctColor(avgAttendance),
                    bg: "var(--surface-alt)",
                  },
                  {
                    label: "Exam Eligible",
                    value: `${eligibleCount} / ${enrolledCourses.length}`,
                    Icon: ShieldCheck,
                    color: "var(--green)",
                    bg: "var(--green-bg)",
                  },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="stat-card"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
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
                        {s.label}
                      </span>
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 9,
                          background: s.bg,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <s.Icon size={16} color={s.color} strokeWidth={2} />
                      </div>
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: 34,
                        fontWeight: 800,
                        color: s.color,
                        lineHeight: 1,
                      }}
                    >
                      {s.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* ── Overview Charts ── */}
              {enrolledCourses.length > 0 &&
                (() => {
                  const barData = enrolledCourses.map((ec) => ({
                    name: (ec.course.courseCode || ec.course.courseName).slice(
                      0,
                      12,
                    ),
                    pct: ec.enroll.attendancePercentage ?? 0,
                    eligible: ec.enroll.eligibleForExam !== false ? 1 : 0,
                  }));
                  const eligibleCount = enrolledCourses.filter(
                    (e) => e.enroll.eligibleForExam !== false,
                  ).length;
                  const ineligibleCount =
                    enrolledCourses.length - eligibleCount;
                  const pieData = [
                    {
                      name: "Eligible",
                      value: eligibleCount,
                      color: "#38b000",
                    },
                    {
                      name: "Ineligible",
                      value: ineligibleCount,
                      color: "#e63946",
                    },
                  ].filter((d) => d.value > 0);
                  return (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "3fr 2fr",
                        gap: 16,
                        marginBottom: 24,
                      }}
                    >
                      <div className="card" style={{ padding: 20 }}>
                        <div
                          style={{
                            fontFamily: "var(--font-display)",
                            fontWeight: 700,
                            fontSize: 15,
                            marginBottom: 2,
                          }}
                        >
                          Attendance % by Course
                        </div>
                        <p
                          style={{
                            fontSize: 12,
                            color: "var(--text-muted)",
                            marginBottom: 16,
                          }}
                        >
                          Your attendance percentage per enrolled course (50%
                          threshold)
                        </p>
                        <ResponsiveContainer width="100%" height={180}>
                          <BarChart
                            data={barData}
                            margin={{ top: 5, right: 5, left: -20, bottom: 5 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="var(--border)"
                              vertical={false}
                            />
                            <XAxis
                              dataKey="name"
                              tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              domain={[0, 100]}
                              tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              contentStyle={{
                                background: "var(--surface)",
                                border: "1px solid var(--border)",
                                borderRadius: 8,
                                fontSize: 12,
                                color: "var(--text)",
                              }}
                              cursor={{ fill: "rgba(255,255,255,0.03)" }}
                              formatter={(v) => [`${v}%`, "Attendance"]}
                            />
                            <ReferenceLine
                              y={50}
                              stroke="var(--yellow-dark)"
                              strokeDasharray="4 4"
                              strokeWidth={1.5}
                              label={{
                                value: "50%",
                                position: "right",
                                fontSize: 10,
                                fill: "var(--yellow-dark)",
                              }}
                            />
                            <Bar
                              dataKey="pct"
                              name="Attendance %"
                              radius={[4, 4, 0, 0]}
                            >
                              {barData.map((entry, i) => (
                                <Cell
                                  key={i}
                                  fill={
                                    entry.pct >= 75
                                      ? "#38b000"
                                      : entry.pct >= 50
                                        ? "#fcf300"
                                        : "#e63946"
                                  }
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="card" style={{ padding: 20 }}>
                        <div
                          style={{
                            fontFamily: "var(--font-display)",
                            fontWeight: 700,
                            fontSize: 15,
                            marginBottom: 2,
                          }}
                        >
                          Course Eligibility
                        </div>
                        <p
                          style={{
                            fontSize: 12,
                            color: "var(--text-muted)",
                            marginBottom: 16,
                          }}
                        >
                          Your exam eligibility status
                        </p>
                        {pieData.length > 0 ? (
                          <ResponsiveContainer width="100%" height={180}>
                            <PieChart>
                              <Pie
                                data={pieData}
                                cx="50%"
                                cy="50%"
                                innerRadius={46}
                                outerRadius={72}
                                dataKey="value"
                                paddingAngle={4}
                                strokeWidth={0}
                              >
                                {pieData.map((entry, i) => (
                                  <Cell key={i} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip
                                contentStyle={{
                                  background: "var(--surface)",
                                  border: "1px solid var(--border)",
                                  borderRadius: 8,
                                  fontSize: 12,
                                }}
                              />
                              <Legend wrapperStyle={{ fontSize: 11 }} />
                            </PieChart>
                          </ResponsiveContainer>
                        ) : null}
                      </div>
                    </div>
                  );
                })()}

              {/* Ineligible warning banner */}
              {enrolledCourses.some(
                (e) => e.enroll.eligibleForExam === false,
              ) && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                    padding: "14px 18px",
                    background: "#fff8f0",
                    border: "1px solid #fed7aa",
                    borderRadius: 12,
                    marginBottom: 24,
                  }}
                >
                  <AlertTriangle
                    size={18}
                    color="var(--warning)"
                    style={{ flexShrink: 0, marginTop: 1 }}
                  />
                  <div>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 14,
                        color: "#92400e",
                      }}
                    >
                      Attendance Warning
                    </div>
                    <div
                      style={{ fontSize: 13, color: "#b45309", marginTop: 2 }}
                    >
                      You are below 50% in one or more courses. Students below
                      50% are not eligible for CAT or FAT exams.
                    </div>
                  </div>
                </div>
              )}

              {/* Attendance cards */}
              {enrolledCourses.length > 0 ? (
                <>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 16,
                    }}
                  >
                    <h2
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: 15,
                        fontWeight: 700,
                        color: "var(--text)",
                      }}
                    >
                      Attendance Overview
                    </h2>
                    {enrolledCourses.length > 4 && (
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ gap: 6 }}
                        onClick={() => setActivePanel("courses")}
                      >
                        View All <ChevronRight size={13} />
                      </button>
                    )}
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(290px, 1fr))",
                      gap: 14,
                    }}
                  >
                    {enrolledCourses
                      .slice(0, 6)
                      .map(({ id, course, enroll }) => {
                        const pct = Math.round(
                          enroll.attendancePercentage ?? 0,
                        );
                        const eligible = enroll.eligibleForExam !== false;
                        return (
                          <div
                            key={id}
                            className="card"
                            style={{
                              padding: 18,
                              display: "flex",
                              alignItems: "center",
                              gap: 16,
                            }}
                          >
                            <AttendanceRing pct={pct} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontFamily: "var(--font-display)",
                                  fontWeight: 700,
                                  fontSize: 14,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                  marginBottom: 3,
                                }}
                              >
                                {course.courseName}
                              </div>
                              <div
                                style={{
                                  fontSize: 12,
                                  color: "var(--text-muted)",
                                  marginBottom: 8,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {course.assignedLecturerName ||
                                  "No lecturer assigned"}
                              </div>
                              <div
                                style={{
                                  display: "flex",
                                  gap: 6,
                                  flexWrap: "wrap",
                                }}
                              >
                                <StatusBadge status={course.status} />
                                <span
                                  className={`badge ${eligible ? "badge-green" : "badge-red"}`}
                                >
                                  {eligible ? "Eligible" : "Ineligible"}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </>
              ) : (
                <div
                  className="card"
                  style={{ padding: "52px 32px", textAlign: "center" }}
                >
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: "50%",
                      background: "var(--cyan-bg)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      margin: "0 auto 18px",
                    }}
                  >
                    <BookOpen size={28} color="var(--cyan)" strokeWidth={1.5} />
                  </div>
                  <h3
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: 18,
                      fontWeight: 700,
                      marginBottom: 8,
                    }}
                  >
                    No courses yet
                  </h3>
                  <p
                    style={{
                      color: "var(--text-muted)",
                      marginBottom: 22,
                      fontSize: 14,
                      maxWidth: 360,
                      margin: "0 auto 22px",
                    }}
                  >
                    You haven&apos;t enrolled in any courses in the{" "}
                    <strong>{currentUser?.department}</strong> department. Use
                    an enrollment key to get started.
                  </p>
                  <button
                    className="btn btn-cyan"
                    style={{ gap: 8 }}
                    onClick={() => setActivePanel("enroll")}
                  >
                    <PlusCircle size={15} /> Enroll in a Course
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ════════════════════════ MY COURSES ════════════════════════ */}
          {activePanel === "courses" && (
            <div className="fade-in">
              {enrolledCourses.length === 0 ? (
                <div
                  className="card"
                  style={{ padding: "52px 32px", textAlign: "center" }}
                >
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: "50%",
                      background: "var(--cyan-bg)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      margin: "0 auto 18px",
                    }}
                  >
                    <BookOpen size={28} color="var(--cyan)" strokeWidth={1.5} />
                  </div>
                  <p style={{ color: "var(--text-muted)", marginBottom: 20 }}>
                    You haven&apos;t enrolled in any courses yet.
                  </p>
                  <button
                    className="btn btn-cyan"
                    style={{ gap: 8 }}
                    onClick={() => setActivePanel("enroll")}
                  >
                    <PlusCircle size={15} /> Enroll in a Course
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(380px, 1fr))",
                    gap: 20,
                  }}
                >
                  {enrolledCourses.map(({ id, course, enroll }) => {
                    const pct = Math.round(enroll.attendancePercentage ?? 0);
                    const eligible = enroll.eligibleForExam !== false;
                    const attended = enroll.attendedClasses ?? 0;
                    const total = enroll.totalClasses ?? 0;

                    return (
                      <div
                        key={id}
                        className="card"
                        style={{ padding: 0, overflow: "hidden" }}
                      >
                        {/* Card header strip */}
                        <div
                          style={{
                            height: 4,
                            background: eligible
                              ? "linear-gradient(90deg, var(--green), var(--cyan))"
                              : "linear-gradient(90deg, var(--danger), #f97316)",
                          }}
                        />

                        <div style={{ padding: 22 }}>
                          {/* Title row */}
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "flex-start",
                              marginBottom: 16,
                            }}
                          >
                            <div
                              style={{ flex: 1, minWidth: 0, marginRight: 12 }}
                            >
                              <div
                                style={{
                                  fontFamily: "var(--font-display)",
                                  fontWeight: 700,
                                  fontSize: 16,
                                  marginBottom: 3,
                                }}
                              >
                                {course.courseName}
                              </div>
                              {course.courseCode && (
                                <div
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: "var(--cyan-dark)",
                                    background: "var(--cyan-bg)",
                                    padding: "2px 8px",
                                    borderRadius: 4,
                                    display: "inline-block",
                                    marginBottom: 4,
                                  }}
                                >
                                  {course.courseCode}
                                </div>
                              )}
                              <div
                                style={{
                                  fontSize: 12,
                                  color: "var(--text-muted)",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 5,
                                }}
                              >
                                <User size={11} />{" "}
                                {course.assignedLecturerName ||
                                  "No lecturer assigned"}
                              </div>
                            </div>
                            <StatusBadge status={course.status} />
                          </div>

                          {/* Attendance progress */}
                          <div style={{ marginBottom: 16 }}>
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                marginBottom: 7,
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 5,
                                  fontSize: 12,
                                  color: "var(--text-muted)",
                                }}
                              >
                                <TrendingUp size={13} /> Attendance
                              </div>
                              <span
                                style={{
                                  fontSize: 15,
                                  fontWeight: 800,
                                  color: pctColor(pct),
                                  fontFamily: "var(--font-display)",
                                }}
                              >
                                {pct}%
                              </span>
                            </div>
                            <div
                              style={{
                                height: 6,
                                background: "var(--surface-alt)",
                                borderRadius: 99,
                                overflow: "hidden",
                              }}
                            >
                              <div
                                style={{
                                  height: "100%",
                                  width: `${pct}%`,
                                  background: pctColor(pct),
                                  borderRadius: 99,
                                  transition: "width 0.6s ease",
                                }}
                              />
                            </div>
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                marginTop: 5,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 11,
                                  color: "var(--text-faint)",
                                }}
                              >
                                {attended} of {total} class
                                {total !== 1 ? "es" : ""} attended
                              </span>
                              <span
                                style={{
                                  fontSize: 11,
                                  color: "var(--text-faint)",
                                }}
                              >
                                Min 50%
                              </span>
                            </div>
                          </div>

                          {/* Eligibility pill */}
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              padding: "10px 14px",
                              borderRadius: 9,
                              background: eligible
                                ? "var(--green-bg)"
                                : "var(--danger-bg)",
                              border: `1px solid ${eligible ? "#bbf7d0" : "#fecaca"}`,
                              marginBottom: 16,
                            }}
                          >
                            {eligible ? (
                              <CheckCircle2
                                size={16}
                                color="var(--green-dark)"
                              />
                            ) : (
                              <XCircle size={16} color="var(--danger)" />
                            )}
                            <div>
                              <div
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  textTransform: "uppercase",
                                  letterSpacing: "0.5px",
                                  color: eligible
                                    ? "var(--green-dark)"
                                    : "var(--danger)",
                                }}
                              >
                                Exam Eligibility
                              </div>
                              <div
                                style={{
                                  fontSize: 12,
                                  fontWeight: 500,
                                  color: eligible
                                    ? "var(--green-dark)"
                                    : "var(--danger)",
                                }}
                              >
                                {eligible
                                  ? "Eligible for CAT & Final Exam"
                                  : "Not eligible — below 50% attendance"}
                              </div>
                            </div>
                          </div>

                          {/* Info grid */}
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "1fr 1fr",
                              gap: 8,
                            }}
                          >
                            {[
                              {
                                Icon: Calendar,
                                label: "Days",
                                value:
                                  (course.days || [])
                                    .map((d) => d.slice(0, 3))
                                    .join(", ") || "—",
                              },
                              {
                                Icon: Clock,
                                label: "Time",
                                value:
                                  course.startTime && course.endTime
                                    ? `${course.startTime} – ${course.endTime}`
                                    : "—",
                              },
                              {
                                Icon: Calendar,
                                label: "Start",
                                value: course.startDate || "—",
                              },
                              {
                                Icon: Calendar,
                                label: "End",
                                value: course.endDate || "—",
                              },
                            ].map((d) => (
                              <div
                                key={d.label}
                                style={{
                                  padding: "8px 11px",
                                  background: "var(--surface-alt)",
                                  borderRadius: 8,
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 5,
                                    fontSize: 10,
                                    color: "var(--text-muted)",
                                    textTransform: "uppercase",
                                    letterSpacing: "0.5px",
                                    marginBottom: 3,
                                  }}
                                >
                                  <d.Icon size={10} /> {d.label}
                                </div>
                                <div style={{ fontSize: 12, fontWeight: 600 }}>
                                  {d.value}
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Last scan */}
                          {enroll.lastScan && (
                            <div
                              style={{
                                marginTop: 12,
                                fontSize: 11,
                                color: "var(--text-faint)",
                                display: "flex",
                                alignItems: "center",
                                gap: 5,
                              }}
                            >
                              <CreditCard size={11} /> Last scan:{" "}
                              {new Date(enroll.lastScan).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ════════════════════════ ENROLL ════════════════════════ */}
          {activePanel === "enroll" && (
            <div className="fade-in" style={{ maxWidth: 520 }}>
              <div className="card" style={{ padding: 32 }}>
                {/* Icon header */}
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    background: "var(--cyan-bg)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    margin: "0 auto 18px",
                  }}
                >
                  <KeyRound
                    size={26}
                    color="var(--cyan-dark)"
                    strokeWidth={1.7}
                  />
                </div>
                <h3
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 20,
                    fontWeight: 700,
                    marginBottom: 6,
                    textAlign: "center",
                  }}
                >
                  Enroll in a Course
                </h3>
                <p
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginBottom: 28,
                    textAlign: "center",
                    lineHeight: 1.7,
                  }}
                >
                  Enter the enrollment key given by your lecturer or HOD to join
                  a course in the <strong>{currentUser?.department}</strong>{" "}
                  department.
                </p>

                <div style={{ marginBottom: 20 }}>
                  <label className="form-label">Enrollment Key</label>
                  <input
                    className="form-input"
                    placeholder="e.g. ABC1234"
                    value={enrollKey}
                    onChange={(e) => setEnrollKey(e.target.value.toUpperCase())}
                    onKeyDown={(e) => e.key === "Enter" && handleEnroll()}
                    style={{
                      fontFamily: "monospace",
                      fontWeight: 700,
                      letterSpacing: 4,
                      fontSize: 20,
                      textAlign: "center",
                      padding: "14px",
                    }}
                  />
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--text-muted)",
                      marginTop: 6,
                    }}
                  >
                    Keys are case-insensitive. Enter exactly as given.
                  </div>
                </div>

                <button
                  className="btn btn-cyan btn-full"
                  onClick={handleEnroll}
                  disabled={submitting || !enrollKey.trim()}
                  style={{ fontSize: 15, padding: "13px 20px", gap: 8 }}
                >
                  {submitting ? (
                    <>
                      <Loader2
                        size={16}
                        style={{ animation: "spin 0.7s linear infinite" }}
                      />{" "}
                      Enrolling...
                    </>
                  ) : (
                    <>
                      <PlusCircle size={16} /> Enroll Now
                    </>
                  )}
                </button>

                {(!currentUser?.studentId || !currentUser?.rfidUid) && (
                  <div
                    className="alert alert-error"
                    style={{ marginTop: 20, gap: 10 }}
                  >
                    <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                    <span>
                      {!currentUser?.studentId && !currentUser?.rfidUid
                        ? "Your Student ID and RFID Card UID are not set."
                        : !currentUser?.studentId
                          ? "Your Student ID is not set."
                          : "Your RFID Card UID is not set — you won't be marked present by the scanner."}{" "}
                      Contact your system administrator.
                    </span>
                  </div>
                )}
              </div>

              {/* Already enrolled list */}
              {enrolledCourses.length > 0 && (
                <div style={{ marginTop: 24 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.6px",
                      color: "var(--text-muted)",
                      marginBottom: 12,
                    }}
                  >
                    Already Enrolled ({enrolledCourses.length})
                  </div>
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 8 }}
                  >
                    {enrolledCourses.map(({ id, course, enroll }) => {
                      const pct = Math.round(enroll.attendancePercentage ?? 0);
                      return (
                        <div
                          key={id}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "12px 16px",
                            background: "var(--surface)",
                            border: "1px solid var(--border)",
                            borderRadius: 10,
                          }}
                        >
                          <div style={{ minWidth: 0, marginRight: 12 }}>
                            <div
                              style={{
                                fontSize: 14,
                                fontWeight: 600,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {course.courseName}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: "var(--text-muted)",
                                marginTop: 2,
                              }}
                            >
                              {course.department}
                            </div>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              flexShrink: 0,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 13,
                                fontWeight: 700,
                                color: pctColor(pct),
                              }}
                            >
                              {pct}%
                            </span>
                            <StatusBadge status={course.status} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ════════════════════════ PROFILE ════════════════════════ */}
          {activePanel === "profile" && (
            <div className="fade-in" style={{ maxWidth: 560 }}>
              {/* Profile header */}
              <div className="card" style={{ padding: 28, marginBottom: 16 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 20,
                    marginBottom: 24,
                    paddingBottom: 24,
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  <div
                    style={{
                      width: 72,
                      height: 72,
                      borderRadius: "50%",
                      background:
                        "linear-gradient(135deg, var(--cyan), var(--cyan-dark))",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: "var(--font-display)",
                      fontWeight: 800,
                      fontSize: 26,
                      color: "#fff",
                      flexShrink: 0,
                    }}
                  >
                    {currentUser?.name?.[0]?.toUpperCase() || "S"}
                  </div>
                  <div>
                    <div
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: 20,
                        marginBottom: 2,
                      }}
                    >
                      {currentUser?.name}
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: "var(--text-muted)",
                        marginBottom: 8,
                      }}
                    >
                      {currentUser?.email}
                    </div>
                    <span
                      style={{
                        fontSize: 12,
                        color: "var(--cyan-dark)",
                        background: "var(--cyan-bg)",
                        padding: "3px 12px",
                        borderRadius: 99,
                        fontWeight: 600,
                      }}
                    >
                      Year {currentUser?.year || "1"} Student
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 10,
                  }}
                >
                  {[
                    {
                      Icon: User,
                      label: "Full Name",
                      value: currentUser?.name,
                    },
                    {
                      Icon: Building2,
                      label: "Department",
                      value: currentUser?.department,
                    },
                    {
                      Icon: GraduationCap,
                      label: "Year",
                      value: `Year ${currentUser?.year || "1"}`,
                    },
                    {
                      Icon: Phone,
                      label: "Phone",
                      value: currentUser?.phone || "Not set",
                    },
                  ].map((d) => (
                    <div
                      key={d.label}
                      style={{
                        padding: "10px 14px",
                        background: "var(--surface-alt)",
                        borderRadius: 9,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                          fontSize: 10,
                          color: "var(--text-muted)",
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                          marginBottom: 4,
                          fontWeight: 600,
                        }}
                      >
                        <d.Icon size={10} /> {d.label}
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>
                        {d.value || "—"}
                      </div>
                    </div>
                  ))}

                  {/* Student ID */}
                  <div
                    style={{
                      padding: "12px 16px",
                      background: "var(--cyan-bg)",
                      border: "1px solid var(--cyan-light)",
                      borderRadius: 9,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 10,
                        color: "var(--cyan-dark)",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        marginBottom: 5,
                        fontWeight: 700,
                      }}
                    >
                      <CreditCard size={11} /> Student ID
                    </div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        color: "var(--cyan-dark)",
                        fontFamily: "monospace",
                        letterSpacing: 2,
                      }}
                    >
                      {currentUser?.studentId ||
                        "Not assigned — contact administrator"}
                    </div>
                  </div>

                  {/* RFID Card UID */}
                  <div
                    style={{
                      padding: "12px 16px",
                      background: "var(--green-bg)",
                      border: "1px solid var(--green-light)",
                      borderRadius: 9,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 10,
                        color: "var(--green-dark)",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        marginBottom: 5,
                        fontWeight: 700,
                      }}
                    >
                      <CreditCard size={11} /> RFID Card UID
                    </div>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        color: "var(--green-dark)",
                        fontFamily: "monospace",
                        letterSpacing: 2,
                      }}
                    >
                      {currentUser?.rfidUid ||
                        "Not assigned — contact administrator"}
                    </div>
                  </div>

                  {/* Email */}
                  <div
                    style={{
                      gridColumn: "1/-1",
                      padding: "10px 14px",
                      background: "var(--surface-alt)",
                      borderRadius: 9,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: 10,
                        color: "var(--text-muted)",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        marginBottom: 4,
                        fontWeight: 600,
                      }}
                    >
                      <Mail size={10} /> Email
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>
                      {currentUser?.email}
                    </div>
                  </div>
                </div>
              </div>

              {/* Password reset */}
              <div className="card" style={{ padding: 24 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 9,
                      background: "var(--surface-alt)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <ShieldCheck size={17} color="var(--text-muted)" />
                  </div>
                  <h3
                    style={{
                      fontFamily: "var(--font-display)",
                      fontWeight: 700,
                      fontSize: 15,
                      margin: 0,
                    }}
                  >
                    Password & Security
                  </h3>
                </div>
                <p
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  A reset link will be sent to{" "}
                  <strong>{currentUser?.email}</strong>.
                </p>
                {resetSent ? (
                  <div className="alert alert-success" style={{ gap: 10 }}>
                    <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                    Reset email sent — check your inbox and follow the
                    instructions.
                  </div>
                ) : (
                  <button
                    className="btn btn-ghost"
                    style={{ gap: 8 }}
                    onClick={handlePasswordReset}
                    disabled={resetLoading}
                  >
                    {resetLoading ? (
                      <>
                        <Loader2
                          size={14}
                          style={{ animation: "spin 0.7s linear infinite" }}
                        />{" "}
                        Sending...
                      </>
                    ) : (
                      <>
                        <RefreshCw size={14} /> Send Password Reset Email
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Toast ── */}
      {toast && (
        <div
          className={`toast toast-${toast.type}`}
          style={{ display: "flex", alignItems: "center", gap: 10 }}
        >
          {toast.type === "success" ? (
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
          ) : (
            <XCircle size={16} style={{ flexShrink: 0 }} />
          )}
          {toast.msg}
        </div>
      )}
    </div>
  );
}
