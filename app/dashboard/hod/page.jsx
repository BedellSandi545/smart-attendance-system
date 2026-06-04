"use client";
import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { signOut, onAuthStateChanged } from "firebase/auth";
import {
  ref,
  get,
  set,
  update,
  onValue,
  remove,
  push,
} from "firebase/database";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  UserCheck,
  GraduationCap,
  BarChart3,
  LogOut,
  Loader2,
  CheckCircle2,
  XCircle,
  Activity,
  Users,
  Building2,
  CalendarDays,
  Calendar,
  Copy,
  RefreshCw,
  Eye,
  Trash2,
  ChevronDown,
  User,
  KeyRound,
  Bell,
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
} from "recharts";

// ── Nav items ──────────────────────────────────────────────
const NAV = [
  { id: "overview", Icon: LayoutDashboard, label: "Dashboard" },
  { id: "courses", Icon: BookOpen, label: "Courses", section: "Academic" },
  { id: "lecturers", Icon: UserCheck, label: "Lecturers" },
  { id: "students", Icon: GraduationCap, label: "Students" },
  { id: "reports", Icon: BarChart3, label: "Reports", section: "Analytics" },
];

// ── Generate random enrollment key ────────────────────────
const genKey = () => Math.random().toString(36).substring(2, 9).toUpperCase();

// ── Days of week ──────────────────────────────────────────
const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

// ── Status badge ──────────────────────────────────────
const StatusBadge = ({ status }) => {
  const map = {
    pending: { cls: "badge-yellow", label: "Pending" },
    active: { cls: "badge-green", label: "Active" },
    ended: { cls: "badge-gray", label: "Ended" },
  };
  const s = map[status] || { cls: "badge-gray", label: status || "Unknown" };
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
};
export default function HODDashboard() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Data
  const [courses, setCourses] = useState({});
  const [lecturers, setLecturers] = useState({});
  const [students, setStudents] = useState({});
  const [enrollments, setEnrollments] = useState({});

  // UI
  const [activePanel, setActivePanel] = useState("overview");
  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");
  const [viewCourse, setViewCourse] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Confirm dialog
  const [confirmModal, setConfirmModal] = useState(null);
  const askConfirm = (message, onConfirm, danger = true) =>
    setConfirmModal({ message, onConfirm, danger });

  // Form
  const [form, setForm] = useState({});
  const [selectedDays, setSelectedDays] = useState([]);

  // ── Auth guard ────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push("/");
        return;
      }
      const snap = await get(ref(db, `/Users/${user.uid}`));
      if (!snap.exists() || snap.val().role !== "hod") {
        router.push("/");
        return;
      }
      setCurrentUser({ uid: user.uid, ...snap.val() });
      setAuthLoading(false);
    });
    return () => unsub();
  }, [router]);

  // ── Real-time data ────────────────────────────────────
  useEffect(() => {
    if (authLoading || !currentUser) return;

    const dept = currentUser.department;

    // Courses in this department
    const unsubCourses = onValue(ref(db, "/Courses"), (snap) => {
      const all = snap.val() || {};
      const filtered = {};
      Object.entries(all).forEach(([id, c]) => {
        if (c.department === dept) filtered[id] = c;
      });
      setCourses(filtered);
    });

    // Lecturers in this department
    const unsubLecturers = onValue(ref(db, "/Users"), (snap) => {
      const all = snap.val() || {};
      const lecs = {};
      const stds = {};
      Object.entries(all).forEach(([id, u]) => {
        if (u.role === "lecturer" && u.department === dept) lecs[id] = u;
        if (u.role === "student" && u.department === dept) stds[id] = u;
      });
      setLecturers(lecs);
      setStudents(stds);
    });

    // Enrollments
    const unsubEnroll = onValue(ref(db, "/Enrollments"), (snap) => {
      setEnrollments(snap.val() || {});
    });

    return () => {
      unsubCourses();
      unsubLecturers();
      unsubEnroll();
    };
  }, [authLoading, currentUser]);

  // ── Toast ─────────────────────────────────────────────
  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  // ── Derived ───────────────────────────────────────────
  const courseList = Object.entries(courses);
  const lecturerList = Object.entries(lecturers);
  const studentList = Object.entries(students);

  const activeCourses = courseList.filter(([, c]) => c.status === "active");
  const pendingCourses = courseList.filter(([, c]) => c.status === "pending");
  const endedCourses = courseList.filter(([, c]) => c.status === "ended");

  // Total enrolled students across all courses in dept
  const totalEnrolled = courseList.reduce((acc, [id]) => {
    return acc + Object.keys(enrollments[id] || {}).length;
  }, 0);

  // ── Form helpers ──────────────────────────────────────
  const setF = (key, val) => setForm((f) => ({ ...f, [key]: val }));

  const toggleDay = (day) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const openModal = (type, data = {}) => {
    setForm({ enrollmentKey: genKey(), ...data });
    setSelectedDays(data.days || []);
    setModal(type);
  };

  const closeModal = () => {
    setModal(null);
    setForm({});
    setSelectedDays([]);
  };

  // ── Create course ─────────────────────────────────────
  const handleCreateCourse = async () => {
    setSubmitting(true);
    try {
      const required = [
        "courseName",
        "startDate",
        "endDate",
        "startTime",
        "endTime",
        "assignedLecturer",
      ];
      for (const f of required) {
        if (!form[f])
          throw new Error(`Please fill all required fields. Missing: ${f}`);
      }
      if (selectedDays.length === 0)
        throw new Error("Please select at least one class day.");

      const courseRef = push(ref(db, "/Courses"));
      const lecturer = lecturers[form.assignedLecturer];

      await set(courseRef, {
        courseName: form.courseName.trim(),
        courseCode: form.courseCode?.trim() || "",
        department: currentUser.department,
        enrollmentKey: form.enrollmentKey,
        assignedLecturer: form.assignedLecturer,
        assignedLecturerName: lecturer?.name || "",
        hodId: currentUser.uid,
        hodName: currentUser.name,
        startDate: form.startDate,
        endDate: form.endDate,
        startTime: form.startTime,
        endTime: form.endTime,
        days: selectedDays,
        roomId: form.roomId || "",
        status: "pending",
        classToday: false,
        classTodayDate: "",
        activeSessionId: "",
        createdAt: Date.now(),
      });

      showToast(`Course "${form.courseName}" created successfully!`);
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Edit course (extend end date) ─────────────────────
  const handleExtendCourse = async () => {
    setSubmitting(true);
    try {
      if (!form.newEndDate) throw new Error("Please select a new end date.");
      await update(ref(db, `/Courses/${form.courseId}`), {
        endDate: form.newEndDate,
      });
      showToast("Course end date updated!");
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Delete course ─────────────────────────────────────
  const deleteCourse = (id, name) => {
    askConfirm(
      `Delete course "${name}"? This action cannot be undone.`,
      async () => {
        await remove(ref(db, `/Courses/${id}`));
        showToast(`Course "${name}" deleted.`);
      },
    );
  };

  // ── Reassign lecturer ─────────────────────────────────
  const reassignLecturer = async () => {
    setSubmitting(true);
    try {
      if (!form.newLecturer) throw new Error("Please select a lecturer.");
      const lecturer = lecturers[form.newLecturer];
      await update(ref(db, `/Courses/${form.courseId}`), {
        assignedLecturer: form.newLecturer,
        assignedLecturerName: lecturer?.name || "",
      });
      showToast("Lecturer reassigned successfully!");
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Logout ────────────────────────────────────────────
  const handleLogout = async () => {
    await signOut(auth);
    router.push("/");
  };

  // ── Filter ────────────────────────────────────────────
  const filterList = (list) =>
    list.filter(([, u]) =>
      JSON.stringify(u).toLowerCase().includes(search.toLowerCase()),
    );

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
            color="var(--green)"
            style={{
              margin: "0 auto 12px",
              animation: "spin 0.7s linear infinite",
              display: "block",
            }}
          />
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
            Loading dashboard...
          </p>
        </div>
      </div>
    );
  }

  const panelTitles = {
    overview: {
      title: "HOD Dashboard",
      sub: `${currentUser?.department} Department Overview`,
    },
    courses: {
      title: "Courses",
      sub: "Manage and create courses for your department",
    },
    lecturers: { title: "Lecturers", sub: "Lecturers in your department" },
    students: {
      title: "Students",
      sub: "Students enrolled in your department",
    },
    reports: {
      title: "Attendance Reports",
      sub: "View attendance statistics for all courses",
    },
  };

  const { title, sub } = panelTitles[activePanel] || {};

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
                  "linear-gradient(135deg, var(--green), var(--green-dark))",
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
                Head of Department
              </div>
            </div>
          </div>
        </div>

        <nav style={{ flex: 1, padding: "12px 10px", overflowY: "auto" }}>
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
                      ? "1px solid rgba(252,243,0,0.20)"
                      : "1px solid transparent",
                  cursor: "pointer",
                }}
                onClick={() => {
                  setActivePanel(item.id);
                  setSearch("");
                  setSidebarOpen(false);
                }}
              >
                <item.Icon size={16} strokeWidth={1.8} />
                <span>{item.label}</span>
              </button>
            </div>
          ))}
        </nav>

        <div
          style={{
            padding: "12px 10px",
            borderTop: "1px solid var(--sidebar-border)",
          }}
        >
          {/* Department badge */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              background: "rgba(56,176,0,0.12)",
              border: "1px solid rgba(56,176,0,0.22)",
              marginBottom: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginBottom: 3,
              }}
            >
              <Building2 size={12} color="var(--green-light)" />
              <span
                style={{
                  fontSize: 10,
                  color: "var(--sidebar-text)",
                  textTransform: "uppercase",
                  letterSpacing: "0.8px",
                  fontWeight: 600,
                }}
              >
                Department
              </span>
            </div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "var(--green-light)",
              }}
            >
              {currentUser?.department}
            </div>
          </div>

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
                  "linear-gradient(135deg, var(--green), var(--green-dark))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: 14,
                color: "#fff",
                flexShrink: 0,
              }}
            >
              {currentUser?.name?.[0]?.toUpperCase() || "H"}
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
                Head of Department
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

      {/* ── Main content ── */}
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
              gap: 12,
              alignItems: "center",
              flexShrink: 0,
            }}
          >
            {activePanel === "courses" && (
              <button
                className="btn btn-primary"
                onClick={() => openModal("createCourse")}
              >
                + Create Course
              </button>
            )}
            {["lecturers", "students"].includes(activePanel) && (
              <input
                className="form-input"
                style={{ width: 220, padding: "8px 14px", fontSize: 13 }}
                placeholder="Search..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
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
                      "linear-gradient(135deg, var(--green), var(--green-dark))",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: 13,
                    color: "#fff",
                  }}
                >
                  {currentUser?.name?.[0]?.toUpperCase() || "H"}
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
                    Head of Department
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
                        openModal("profile");
                        setShowProfile(false);
                      },
                    },
                    {
                      Icon: KeyRound,
                      label: "Change Password",
                      action: async () => {
                        const { sendPasswordResetEmail } =
                          await import("firebase/auth");
                        try {
                          await sendPasswordResetEmail(auth, currentUser.email);
                          showToast("Password reset email sent!");
                        } catch {
                          showToast("Failed", "error");
                        }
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
                        transition: "background 0.15s",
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
          {/* ── Overview ── */}
          {activePanel === "overview" && (
            <div className="fade-in">
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4,1fr)",
                  gap: 16,
                  marginBottom: 32,
                }}
              >
                {[
                  {
                    label: "Total Courses",
                    value: courseList.length,
                    Icon: BookOpen,
                    color: "var(--green)",
                    bg: "var(--green-bg)",
                  },
                  {
                    label: "Active Courses",
                    value: activeCourses.length,
                    Icon: Activity,
                    color: "var(--cyan)",
                    bg: "var(--cyan-bg)",
                  },
                  {
                    label: "Lecturers",
                    value: lecturerList.length,
                    Icon: UserCheck,
                    color: "var(--yellow-dark)",
                    bg: "var(--yellow-bg)",
                  },
                  {
                    label: "Total Enrolled",
                    value: totalEnrolled,
                    Icon: GraduationCap,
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
              {(() => {
                const courseChartData = courseList.map(([id, c]) => {
                  const enr = Object.entries(enrollments[id] || {});
                  const eligible = enr.filter(
                    ([, e]) => e.eligibleForExam !== false,
                  ).length;
                  const avgPct =
                    enr.length > 0
                      ? Math.round(
                          enr.reduce(
                            (a, [, e]) => a + (e.attendancePercentage || 0),
                            0,
                          ) / enr.length,
                        )
                      : 0;
                  return {
                    name: (c.courseCode || c.courseName).slice(0, 12),
                    enrolled: enr.length,
                    eligible,
                    ineligible: enr.length - eligible,
                    avgPct,
                  };
                });
                const totalEligible = courseChartData.reduce(
                  (a, c) => a + c.eligible,
                  0,
                );
                const totalIneligible = courseChartData.reduce(
                  (a, c) => a + c.ineligible,
                  0,
                );
                const pieData = [
                  { name: "Eligible", value: totalEligible, color: "#38b000" },
                  {
                    name: "Ineligible",
                    value: totalIneligible,
                    color: "#e63946",
                  },
                ].filter((d) => d.value > 0);
                return courseList.length > 0 ? (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "3fr 2fr",
                      gap: 16,
                      marginBottom: 32,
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
                        Avg Attendance % per Course
                      </div>
                      <p
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted)",
                          marginBottom: 16,
                        }}
                      >
                        Average attendance percentage across all department
                        courses
                      </p>
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart
                          data={courseChartData}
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
                            formatter={(v) => [`${v}%`, "Avg %"]}
                          />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar
                            dataKey="avgPct"
                            name="Avg %"
                            fill="#48cae4"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="enrolled"
                            name="Enrolled"
                            fill="#64748b"
                            radius={[4, 4, 0, 0]}
                          />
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
                        Student Eligibility
                      </div>
                      <p
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted)",
                          marginBottom: 16,
                        }}
                      >
                        Across all department courses
                      </p>
                      {pieData.length > 0 ? (
                        <ResponsiveContainer width="100%" height={200}>
                          <PieChart>
                            <Pie
                              data={pieData}
                              cx="50%"
                              cy="50%"
                              innerRadius={52}
                              outerRadius={80}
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
                      ) : (
                        <div
                          style={{
                            height: 200,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "var(--text-muted)",
                            fontSize: 13,
                          }}
                        >
                          No session data yet
                        </div>
                      )}
                    </div>
                  </div>
                ) : null;
              })()}

              {/* Recent courses */}
              <div className="card">
                <div
                  style={{
                    padding: "18px 24px",
                    borderBottom: "1px solid var(--border)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <h3
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: 16,
                      fontWeight: 700,
                    }}
                  >
                    Your Courses
                  </h3>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => setActivePanel("courses")}
                  >
                    View All
                  </button>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Course</th>
                        <th>Lecturer</th>
                        <th>Start Date</th>
                        <th>End Date</th>
                        <th>Status</th>
                        <th>Enrolled</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courseList.slice(0, 5).map(([id, c]) => (
                        <tr key={id}>
                          <td>
                            <div className="font-medium">{c.courseName}</div>
                            {c.courseCode && (
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "var(--text-muted)",
                                }}
                              >
                                {c.courseCode}
                              </div>
                            )}
                          </td>
                          <td
                            style={{ color: "var(--text-muted)", fontSize: 13 }}
                          >
                            {c.assignedLecturerName || "—"}
                          </td>
                          <td style={{ fontSize: 13 }}>{c.startDate}</td>
                          <td style={{ fontSize: 13 }}>{c.endDate}</td>
                          <td>
                            <StatusBadge status={c.status} />
                          </td>
                          <td>{Object.keys(enrollments[id] || {}).length}</td>
                        </tr>
                      ))}
                      {courseList.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            style={{
                              textAlign: "center",
                              padding: 48,
                              color: "var(--text-muted)",
                            }}
                          >
                            No courses yet. Create your first course.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── Courses ── */}
          {activePanel === "courses" && (
            <div className="fade-in">
              {/* Status filter tabs */}
              <div
                style={{
                  display: "flex",
                  gap: 4,
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 4,
                  width: "fit-content",
                  marginBottom: 20,
                }}
              >
                {[
                  { label: `All (${courseList.length})`, filter: "all" },
                  {
                    label: `Active (${activeCourses.length})`,
                    filter: "active",
                  },
                  {
                    label: `Pending (${pendingCourses.length})`,
                    filter: "pending",
                  },
                  { label: `Ended (${endedCourses.length})`, filter: "ended" },
                ].map((t) => (
                  <button
                    key={t.filter}
                    className={`btn btn-sm ${form.statusFilter === t.filter ? "btn-primary" : "btn-ghost"}`}
                    style={{ border: "none" }}
                    onClick={() => setF("statusFilter", t.filter)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                  gap: 16,
                }}
              >
                {courseList
                  .filter(
                    ([, c]) =>
                      !form.statusFilter ||
                      form.statusFilter === "all" ||
                      c.status === form.statusFilter,
                  )
                  .map(([id, c]) => {
                    const enrolled = Object.keys(enrollments[id] || {}).length;
                    return (
                      <div
                        key={id}
                        className="card card-hover"
                        style={{ padding: 20 }}
                      >
                        {/* Header */}
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            marginBottom: 12,
                          }}
                        >
                          <div>
                            <div
                              style={{
                                fontFamily: "var(--font-display)",
                                fontWeight: 700,
                                fontSize: 15,
                                marginBottom: 2,
                              }}
                            >
                              {c.courseName}
                            </div>
                            {c.courseCode && (
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "var(--text-muted)",
                                }}
                              >
                                {c.courseCode}
                              </div>
                            )}
                          </div>
                          <StatusBadge status={c.status} />
                        </div>

                        {/* Details */}
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: 8,
                            marginBottom: 14,
                          }}
                        >
                          {[
                            {
                              label: "Lecturer",
                              value: c.assignedLecturerName || "—",
                            },
                            { label: "Enrolled", value: enrolled },
                            { label: "Start", value: c.startDate },
                            { label: "End", value: c.endDate },
                            {
                              label: "Time",
                              value: `${c.startTime} - ${c.endTime}`,
                            },
                            {
                              label: "Days",
                              value: (c.days || []).join(", ") || "—",
                            },
                          ].map((d) => (
                            <div key={d.label}>
                              <div
                                style={{
                                  fontSize: 10,
                                  color: "var(--text-muted)",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.5px",
                                }}
                              >
                                {d.label}
                              </div>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 500,
                                  marginTop: 2,
                                }}
                              >
                                {d.value}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Enrollment key */}
                        <div
                          style={{
                            padding: "8px 12px",
                            background: "var(--yellow-bg)",
                            border: "1px solid var(--yellow-light)",
                            borderRadius: 8,
                            marginBottom: 14,
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <div>
                            <div
                              style={{
                                fontSize: 10,
                                color: "#7a7400",
                                fontWeight: 600,
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                              }}
                            >
                              Enrollment Key
                            </div>
                            <div
                              style={{
                                fontFamily: "monospace",
                                fontSize: 16,
                                fontWeight: 700,
                                color: "#4a4400",
                                letterSpacing: 2,
                              }}
                            >
                              {c.enrollmentKey}
                            </div>
                          </div>
                          <Copy
                            size={14}
                            color="#7a7400"
                            style={{ cursor: "pointer" }}
                            onClick={() => {
                              navigator.clipboard.writeText(c.enrollmentKey);
                              showToast("Enrollment key copied!");
                            }}
                          />
                        </div>

                        {/* Actions */}
                        <div
                          style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
                        >
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ gap: 6 }}
                            onClick={() =>
                              openModal("extendCourse", {
                                courseId: id,
                                currentEndDate: c.endDate,
                              })
                            }
                          >
                            <CalendarDays size={13} /> Extend
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ gap: 6 }}
                            onClick={() =>
                              openModal("reassign", {
                                courseId: id,
                                currentLecturer: c.assignedLecturer,
                              })
                            }
                          >
                            <UserCheck size={13} /> Reassign
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ gap: 6 }}
                            onClick={() => setViewCourse({ id, ...c })}
                          >
                            <Eye size={13} /> View
                          </button>
                          {c.status === "pending" && (
                            <button
                              className="btn btn-danger btn-sm"
                              style={{ gap: 6 }}
                              onClick={() => deleteCourse(id, c.courseName)}
                            >
                              <Trash2 size={13} /> Delete
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                {courseList.length === 0 && (
                  <div
                    style={{
                      gridColumn: "1/-1",
                      textAlign: "center",
                      padding: 60,
                      color: "var(--text-muted)",
                    }}
                  >
                    <div
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: "50%",
                        background: "var(--green-bg)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        margin: "0 auto 18px",
                      }}
                    >
                      <BookOpen
                        size={28}
                        color="var(--green)"
                        strokeWidth={1.5}
                      />
                    </div>
                    <p>
                      No courses yet. Click &quot;Create Course&quot; to get
                      started.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Lecturers ── */}
          {activePanel === "lecturers" && (
            <div className="card fade-in" style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Staff ID</th>
                    <th>Courses Assigned</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filterList(lecturerList).map(([uid, u]) => {
                    const assignedCourses = courseList.filter(
                      ([, c]) => c.assignedLecturer === uid,
                    ).length;
                    return (
                      <tr key={uid}>
                        <td>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                            }}
                          >
                            <div
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: "50%",
                                background: "var(--cyan-bg)",
                                color: "var(--cyan-dark)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: 700,
                                fontSize: 13,
                              }}
                            >
                              {u.name?.[0]?.toUpperCase()}
                            </div>
                            <span style={{ fontWeight: 500 }}>{u.name}</span>
                          </div>
                        </td>
                        <td
                          style={{ color: "var(--text-muted)", fontSize: 13 }}
                        >
                          {u.email}
                        </td>
                        <td>
                          <code
                            style={{
                              fontSize: 12,
                              color: "var(--cyan-dark)",
                              background: "var(--cyan-bg)",
                              padding: "2px 8px",
                              borderRadius: 4,
                            }}
                          >
                            {u.staffId || "—"}
                          </code>
                        </td>
                        <td>
                          <span className="badge badge-green">
                            {assignedCourses} course
                            {assignedCourses !== 1 ? "s" : ""}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`badge ${u.active !== false ? "badge-green" : "badge-red"}`}
                          >
                            {u.active !== false ? "Active" : "Inactive"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filterList(lecturerList).length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        style={{
                          textAlign: "center",
                          padding: 48,
                          color: "var(--text-muted)",
                        }}
                      >
                        No lecturers in your department yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ── Students ── */}
          {activePanel === "students" && (
            <div className="card fade-in" style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Student ID</th>
                    <th>RFID Card UID</th>
                    <th>Year</th>
                    <th>Enrolled Courses</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filterList(studentList).map(([uid, u]) => {
                    const enrolledCount = courseList.filter(
                      ([id]) => enrollments[id]?.[u.studentId],
                    ).length;
                    return (
                      <tr key={uid}>
                        <td>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                            }}
                          >
                            <div
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: "50%",
                                background: "var(--green-bg)",
                                color: "var(--green-dark)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: 700,
                                fontSize: 13,
                              }}
                            >
                              {u.name?.[0]?.toUpperCase()}
                            </div>
                            <span style={{ fontWeight: 500 }}>{u.name}</span>
                          </div>
                        </td>
                        <td
                          style={{ color: "var(--text-muted)", fontSize: 13 }}
                        >
                          {u.email}
                        </td>
                        <td>
                          <code
                            style={{
                              fontSize: 12,
                              color: "var(--green-dark)",
                              background: "var(--green-bg)",
                              padding: "2px 8px",
                              borderRadius: 4,
                            }}
                          >
                            {u.studentId || "—"}
                          </code>
                        </td>
                        <td>
                          {u.rfidUid ? (
                            <code
                              style={{
                                fontSize: 12,
                                color: "var(--cyan-dark)",
                                background: "var(--cyan-bg)",
                                padding: "2px 8px",
                                borderRadius: 4,
                              }}
                            >
                              {u.rfidUid}
                            </code>
                          ) : (
                            <span
                              style={{
                                fontSize: 12,
                                color: "var(--text-faint)",
                              }}
                            >
                              Not set
                            </span>
                          )}
                        </td>
                        <td>Year {u.year || "1"}</td>
                        <td>
                          <span className="badge badge-cyan">
                            {enrolledCount} course
                            {enrolledCount !== 1 ? "s" : ""}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`badge ${u.active !== false ? "badge-green" : "badge-red"}`}
                          >
                            {u.active !== false ? "Active" : "Inactive"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filterList(studentList).length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        style={{
                          textAlign: "center",
                          padding: 48,
                          color: "var(--text-muted)",
                        }}
                      >
                        No students in your department yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ── Reports ── */}
          {activePanel === "reports" && (
            <div className="fade-in">
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                  gap: 16,
                }}
              >
                {courseList.map(([id, c]) => {
                  const enrolled = Object.entries(enrollments[id] || {});
                  const eligible = enrolled.filter(
                    ([, e]) => e.eligibleForExam !== false,
                  ).length;
                  const ineligible = enrolled.length - eligible;
                  const avgPct =
                    enrolled.length > 0
                      ? Math.round(
                          enrolled.reduce(
                            (a, [, e]) => a + (e.attendancePercentage || 100),
                            0,
                          ) / enrolled.length,
                        )
                      : 100;

                  return (
                    <div key={id} className="card" style={{ padding: 20 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: 16,
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontFamily: "var(--font-display)",
                              fontWeight: 700,
                              fontSize: 15,
                            }}
                          >
                            {c.courseName}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted)",
                              marginTop: 2,
                            }}
                          >
                            {c.assignedLecturerName}
                          </div>
                        </div>
                        <StatusBadge status={c.status} />
                      </div>

                      {/* Attendance bar */}
                      <div style={{ marginBottom: 16 }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: 6,
                          }}
                        >
                          <span
                            style={{ fontSize: 12, color: "var(--text-muted)" }}
                          >
                            Avg Attendance
                          </span>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color:
                                avgPct >= 75
                                  ? "var(--green)"
                                  : avgPct >= 50
                                    ? "var(--yellow-dark)"
                                    : "var(--danger)",
                            }}
                          >
                            {avgPct}%
                          </span>
                        </div>
                        <div
                          style={{
                            height: 8,
                            background: "var(--surface-alt)",
                            borderRadius: 99,
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              height: "100%",
                              width: `${avgPct}%`,
                              background:
                                avgPct >= 75
                                  ? "var(--green)"
                                  : avgPct >= 50
                                    ? "var(--yellow-dark)"
                                    : "var(--danger)",
                              borderRadius: 99,
                              transition: "width 0.5s ease",
                            }}
                          />
                        </div>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr 1fr",
                          gap: 8,
                        }}
                      >
                        {[
                          {
                            label: "Enrolled",
                            value: enrolled.length,
                            color: "var(--cyan)",
                          },
                          {
                            label: "Eligible",
                            value: eligible,
                            color: "var(--green)",
                          },
                          {
                            label: "Ineligible",
                            value: ineligible,
                            color: "var(--danger)",
                          },
                        ].map((s) => (
                          <div
                            key={s.label}
                            style={{
                              textAlign: "center",
                              padding: "10px 6px",
                              background: "var(--surface-alt)",
                              borderRadius: 8,
                            }}
                          >
                            <div
                              style={{
                                fontFamily: "var(--font-display)",
                                fontSize: 22,
                                fontWeight: 800,
                                color: s.color,
                              }}
                            >
                              {s.value}
                            </div>
                            <div
                              style={{
                                fontSize: 10,
                                color: "var(--text-muted)",
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                                marginTop: 2,
                              }}
                            >
                              {s.label}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}

                {courseList.length === 0 && (
                  <div
                    style={{
                      gridColumn: "1/-1",
                      textAlign: "center",
                      padding: 60,
                      color: "var(--text-muted)",
                    }}
                  >
                    <div
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: "50%",
                        background: "var(--green-bg)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        margin: "0 auto 18px",
                      }}
                    >
                      <BarChart3
                        size={28}
                        color="var(--green)"
                        strokeWidth={1.5}
                      />
                    </div>
                    <p>
                      No courses yet. Create courses to see attendance reports.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Create Course Modal ── */}
      {modal === "createCourse" && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div className="modal" style={{ maxWidth: 600 }}>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 20,
                fontWeight: 700,
                marginBottom: 4,
              }}
            >
              Create New Course
            </h3>
            <p
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                marginBottom: 24,
              }}
            >
              Fill in all details for the new course
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 16,
              }}
            >
              <div className="form-group" style={{ gridColumn: "1/-1" }}>
                <label className="form-label">Course Name *</label>
                <input
                  className="form-input"
                  placeholder="e.g. Introduction to Programming"
                  value={form.courseName || ""}
                  onChange={(e) => setF("courseName", e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Course Code</label>
                <input
                  className="form-input"
                  placeholder="e.g. CS101"
                  value={form.courseCode || ""}
                  onChange={(e) => setF("courseCode", e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Assign Lecturer *</label>
                <select
                  className="form-select"
                  value={form.assignedLecturer || ""}
                  onChange={(e) => setF("assignedLecturer", e.target.value)}
                >
                  <option value="">Select Lecturer</option>
                  {lecturerList.map(([id, l]) => (
                    <option key={id} value={id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Start Date *</label>
                <input
                  className="form-input"
                  type="date"
                  value={form.startDate || ""}
                  onChange={(e) => setF("startDate", e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">End Date *</label>
                <input
                  className="form-input"
                  type="date"
                  value={form.endDate || ""}
                  onChange={(e) => setF("endDate", e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Start Time *</label>
                <input
                  className="form-input"
                  type="time"
                  value={form.startTime || ""}
                  onChange={(e) => setF("startTime", e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">End Time *</label>
                <input
                  className="form-input"
                  type="time"
                  value={form.endTime || ""}
                  onChange={(e) => setF("endTime", e.target.value)}
                />
              </div>

              {/* Days selector */}
              <div className="form-group" style={{ gridColumn: "1/-1" }}>
                <label className="form-label">Class Days *</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      style={{
                        padding: "6px 14px",
                        borderRadius: 99,
                        fontSize: 13,
                        fontWeight: 500,
                        cursor: "pointer",
                        border: `1.5px solid ${selectedDays.includes(day) ? "var(--green)" : "var(--border)"}`,
                        background: selectedDays.includes(day)
                          ? "var(--green-bg)"
                          : "transparent",
                        color: selectedDays.includes(day)
                          ? "var(--green-dark)"
                          : "var(--text-muted)",
                        transition: "all 0.15s",
                      }}
                    >
                      {day.slice(0, 3)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Enrollment key */}
              <div className="form-group" style={{ gridColumn: "1/-1" }}>
                <label className="form-label">
                  Enrollment Key (auto-generated)
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    className="form-input"
                    value={form.enrollmentKey || ""}
                    readOnly
                    style={{
                      fontFamily: "monospace",
                      fontWeight: 700,
                      letterSpacing: 2,
                      color: "var(--green-dark)",
                      background: "var(--green-bg)",
                    }}
                  />
                  <button
                    className="btn btn-ghost"
                    style={{ flexShrink: 0, gap: 6 }}
                    onClick={() => setF("enrollmentKey", genKey())}
                  >
                    <RefreshCw size={13} /> Regenerate
                  </button>
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                gap: 4,
                marginTop: 24,
                marginBottom: 20,
              }}
            >
              <div
                style={{
                  height: 3,
                  flex: 1,
                  borderRadius: 99,
                  background: "var(--yellow)",
                }}
              />
              <div
                style={{
                  height: 3,
                  flex: 1,
                  borderRadius: 99,
                  background: "var(--green)",
                }}
              />
              <div
                style={{
                  height: 3,
                  flex: 1,
                  borderRadius: 99,
                  background: "var(--cyan)",
                }}
              />
            </div>

            <div style={{ display: "flex", gap: 12 }}>
              <button
                className="btn btn-ghost"
                onClick={closeModal}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={handleCreateCourse}
                disabled={submitting}
                style={{ flex: 2 }}
              >
                {submitting ? (
                  <>
                    <span className="spinner" /> Creating...
                  </>
                ) : (
                  "Create Course →"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Extend Course Modal ── */}
      {modal === "extendCourse" && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div className="modal" style={{ maxWidth: 420 }}>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 20,
                fontWeight: 700,
                marginBottom: 4,
              }}
            >
              Extend Course End Date
            </h3>
            <p
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                marginBottom: 24,
              }}
            >
              Current end date: <strong>{form.currentEndDate}</strong>
            </p>
            <div className="form-group" style={{ marginBottom: 24 }}>
              <label className="form-label">New End Date *</label>
              <input
                className="form-input"
                type="date"
                value={form.newEndDate || ""}
                onChange={(e) => setF("newEndDate", e.target.value)}
                min={form.currentEndDate}
              />
            </div>
            <div style={{ display: "flex", gap: 12 }}>
              <button
                className="btn btn-ghost"
                onClick={closeModal}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={handleExtendCourse}
                disabled={submitting}
                style={{ flex: 2 }}
              >
                {submitting ? (
                  <>
                    <span className="spinner" /> Saving...
                  </>
                ) : (
                  "Save New Date →"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Reassign Lecturer Modal ── */}
      {modal === "reassign" && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div className="modal" style={{ maxWidth: 420 }}>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 20,
                fontWeight: 700,
                marginBottom: 4,
              }}
            >
              Reassign Lecturer
            </h3>
            <p
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                marginBottom: 24,
              }}
            >
              Select a new lecturer for this course
            </p>
            <div className="form-group" style={{ marginBottom: 24 }}>
              <label className="form-label">Select Lecturer *</label>
              <select
                className="form-select"
                value={form.newLecturer || form.currentLecturer || ""}
                onChange={(e) => setF("newLecturer", e.target.value)}
              >
                <option value="">Select Lecturer</option>
                {lecturerList.map(([id, l]) => (
                  <option key={id} value={id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: "flex", gap: 12 }}>
              <button
                className="btn btn-ghost"
                onClick={closeModal}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={reassignLecturer}
                disabled={submitting}
                style={{ flex: 2 }}
              >
                {submitting ? (
                  <>
                    <span className="spinner" /> Saving...
                  </>
                ) : (
                  "Reassign →"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── View Course Modal ── */}
      {viewCourse && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setViewCourse(null)}
        >
          <div className="modal" style={{ maxWidth: 560 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                marginBottom: 20,
              }}
            >
              <div>
                <h3
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 20,
                    fontWeight: 700,
                  }}
                >
                  {viewCourse.courseName}
                </h3>
                {viewCourse.courseCode && (
                  <div
                    style={{
                      fontSize: 13,
                      color: "var(--text-muted)",
                      marginTop: 2,
                    }}
                  >
                    {viewCourse.courseCode}
                  </div>
                )}
              </div>
              <StatusBadge status={viewCourse.status} />
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
                marginBottom: 20,
              }}
            >
              {[
                {
                  label: "Lecturer",
                  value: viewCourse.assignedLecturerName || "—",
                },
                { label: "Department", value: viewCourse.department },
                { label: "Start Date", value: viewCourse.startDate },
                { label: "End Date", value: viewCourse.endDate },
                {
                  label: "Time",
                  value: `${viewCourse.startTime} - ${viewCourse.endTime}`,
                },
                {
                  label: "Days",
                  value: (viewCourse.days || []).join(", ") || "—",
                },
                {
                  label: "Enrolled",
                  value: Object.keys(enrollments[viewCourse.id] || {}).length,
                },
                { label: "Room", value: viewCourse.roomId || "Not assigned" },
              ].map((d) => (
                <div
                  key={d.label}
                  style={{
                    padding: "10px 14px",
                    background: "var(--surface-alt)",
                    borderRadius: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--text-muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      marginBottom: 3,
                    }}
                  >
                    {d.label}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{d.value}</div>
                </div>
              ))}
            </div>

            {/* Enrollment key */}
            <div
              style={{
                padding: "12px 16px",
                background: "var(--yellow-bg)",
                border: "1px solid var(--yellow-light)",
                borderRadius: 8,
                marginBottom: 20,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 10,
                    color: "#7a7400",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                  }}
                >
                  Enrollment Key
                </div>
                <div
                  style={{
                    fontFamily: "monospace",
                    fontSize: 20,
                    fontWeight: 700,
                    color: "#4a4400",
                    letterSpacing: 3,
                  }}
                >
                  {viewCourse.enrollmentKey}
                </div>
              </div>
              <Copy
                size={14}
                color="#7a7400"
                style={{ cursor: "pointer" }}
                onClick={() => {
                  navigator.clipboard.writeText(viewCourse.enrollmentKey);
                  showToast("Copied!");
                }}
              />
            </div>

            {/* Enrolled students list */}
            <div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  fontSize: 14,
                  marginBottom: 10,
                }}
              >
                Enrolled Students (
                {Object.keys(enrollments[viewCourse.id] || {}).length})
              </div>
              <div style={{ maxHeight: 200, overflowY: "auto" }}>
                {Object.entries(enrollments[viewCourse.id] || {}).map(
                  ([sid, e]) => (
                    <div
                      key={sid}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "8px 12px",
                        borderRadius: 8,
                        marginBottom: 4,
                        background: "var(--surface-alt)",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>
                          {e.studentName || sid}
                        </div>
                        <div
                          style={{ fontSize: 11, color: "var(--text-muted)" }}
                        >
                          {sid}
                        </div>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color:
                              (e.attendancePercentage || 100) >= 30
                                ? "var(--green)"
                                : "var(--danger)",
                          }}
                        >
                          {Math.round(e.attendancePercentage || 100)}%
                        </div>
                        <span
                          className={`badge ${e.eligibleForExam !== false ? "badge-green" : "badge-red"}`}
                          style={{ fontSize: 10 }}
                        >
                          {e.eligibleForExam !== false
                            ? "Eligible"
                            : "Ineligible"}
                        </span>
                      </div>
                    </div>
                  ),
                )}
                {Object.keys(enrollments[viewCourse.id] || {}).length === 0 && (
                  <div
                    style={{
                      textAlign: "center",
                      padding: 20,
                      color: "var(--text-muted)",
                      fontSize: 13,
                    }}
                  >
                    No students enrolled yet.
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: 20 }}>
              <button
                className="btn btn-ghost btn-full"
                onClick={() => setViewCourse(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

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

      {/* ── HOD Profile Modal ── */}
      {modal === "profile" && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div className="modal" style={{ maxWidth: 520 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 24,
              }}
            >
              <h3
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 20,
                  fontWeight: 700,
                }}
              >
                My Profile
              </h3>
              <button className="btn btn-ghost btn-sm" onClick={closeModal}>
                ✕
              </button>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: 16,
                background: "var(--surface-alt)",
                borderRadius: 12,
                marginBottom: 24,
              }}
            >
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  background:
                    "linear-gradient(135deg, var(--green), var(--green-dark))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: 24,
                  color: "#fff",
                  flexShrink: 0,
                }}
              >
                {currentUser?.name?.[0]?.toUpperCase() || "H"}
              </div>
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 18,
                  }}
                >
                  {currentUser?.name}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {currentUser?.email}
                </div>
                <span
                  className="badge badge-green"
                  style={{ marginTop: 6, fontSize: 11 }}
                >
                  Head of Department
                </span>
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
                marginBottom: 24,
              }}
            >
              {[
                { label: "Full Name", value: currentUser?.name },
                { label: "Email", value: currentUser?.email },
                { label: "Department", value: currentUser?.department || "—" },
                { label: "Role", value: "Head of Department" },
                { label: "Courses in Department", value: courseList.length },
                { label: "Total Students", value: studentList.length },
              ].map((d) => (
                <div
                  key={d.label}
                  style={{
                    padding: "12px 14px",
                    background: "var(--surface-alt)",
                    borderRadius: 9,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--text-muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      marginBottom: 4,
                    }}
                  >
                    {d.label}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    {d.value ?? "—"}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 12 }}>
              <button
                className="btn btn-ghost"
                onClick={closeModal}
                style={{ flex: 1 }}
              >
                Close
              </button>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  const { sendPasswordResetEmail } =
                    await import("firebase/auth");
                  try {
                    await sendPasswordResetEmail(auth, currentUser.email);
                    showToast("Password reset email sent!");
                  } catch {
                    showToast("Failed", "error");
                  }
                  closeModal();
                }}
                style={{ flex: 1 }}
              >
                <KeyRound size={14} /> Change Password
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Confirm Modal ── */}
      {confirmModal && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setConfirmModal(null)}
        >
          <div className="modal" style={{ maxWidth: 420 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                marginBottom: 20,
              }}
            >
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: confirmModal.danger
                    ? "var(--danger-bg)"
                    : "var(--cyan-bg)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Trash2
                  size={18}
                  color={confirmModal.danger ? "var(--danger)" : "var(--cyan)"}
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
                  Confirm Action
                </h3>
                <p
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 4,
                    marginBottom: 0,
                  }}
                >
                  {confirmModal.message}
                </p>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setConfirmModal(null)}
              >
                Cancel
              </button>
              <button
                className={`btn ${confirmModal.danger ? "btn-danger" : "btn-primary"}`}
                style={{ flex: 1 }}
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
