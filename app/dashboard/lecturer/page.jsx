"use client";
import { useState, useEffect, useRef } from "react";
import { auth, db } from "@/lib/firebase";
import {
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
} from "firebase/auth";
import { ref, get, set, update, onValue, push } from "firebase/database";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  Radio,
  BarChart3,
  LogOut,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Activity,
  GraduationCap,
  Clock,
  CalendarDays,
  Play,
  Square,
  Wifi,
  WifiOff,
  Users,
  Copy,
  ChevronDown,
  User,
  KeyRound,
  Bell,
  TrendingUp,
  Eye,
  Building2,
  Download,
  Filter,
  FileText,
  History,
  Search,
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
  LineChart,
  Line,
  ReferenceLine,
} from "recharts";

// ── Nav ────────────────────────────────────────────────────
const NAV = [
  { id: "overview", Icon: LayoutDashboard, label: "Dashboard" },
  { id: "courses", Icon: BookOpen, label: "My Courses", section: "Teaching" },
  { id: "attendance", Icon: Radio, label: "Take Attendance" },
  { id: "reports", Icon: BarChart3, label: "Reports", section: "Analytics" },
  { id: "history", Icon: History, label: "Attendance History" },
];

// ── Status badge ───────────────────────────────────────────
const StatusBadge = ({ status }) => {
  const map = {
    pending: { cls: "badge-yellow", label: "Pending" },
    active: { cls: "badge-green", label: "Active" },
    ended: { cls: "badge-gray", label: "Ended" },
  };
  const s = map[status] || { cls: "badge-gray", label: status || "Unknown" };
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
};

// ── Attendance % bar ───────────────────────────────────────
const PctBar = ({ pct }) => {
  const color =
    pct >= 75
      ? "var(--green)"
      : pct >= 50
        ? "var(--yellow-dark)"
        : "var(--danger)";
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
            width: `${pct}%`,
            background: color,
            borderRadius: 99,
          }}
        />
      </div>
      <span style={{ fontSize: 12, fontWeight: 700, color, minWidth: 36 }}>
        {pct}%
      </span>
    </div>
  );
};

// ── Total planned sessions calculator ─────────────────────
function calcTotalPlanned(startDate, endDate, classDays) {
  if (!startDate || !endDate || !classDays || classDays.length === 0) return 1;
  const start = new Date(startDate + "T00:00:00");
  const end = new Date(endDate + "T00:00:00");
  if (isNaN(start) || isNaN(end) || end < start) return 1;
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const dayName = cur.toLocaleDateString("en-US", { weekday: "long" });
    if (classDays.includes(dayName)) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return Math.max(1, count);
}

// ── CSV Export Utilities ───────────────────────────────────
function downloadCSV(rows, filename) {
  const csv = rows
    .map((r) =>
      r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","),
    )
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportCourseReport(
  course,
  courseId,
  enrollments,
  sessions,
  attendanceData,
) {
  const enrolled = Object.entries(enrollments[courseId] || {});
  const courseSessions = Object.entries(sessions[courseId] || {}).sort((a, b) =>
    (a[1].date || "").localeCompare(b[1].date || ""),
  );

  const header = [
    "Student ID",
    "Student Name",
    ...courseSessions.map(([, s]) => s.date || "Unknown"),
    "Attended",
    "Total Sessions",
    "Total Planned",
    "Attendance %",
    "Eligible",
  ];

  const rows = enrolled.map(([studentId, e]) => {
    const sessionStatuses = courseSessions.map(([sessionId]) => {
      const rec = attendanceData?.[courseId]?.[sessionId]?.[studentId];
      return rec?.status === "present" ? "Present" : rec ? "Absent" : "—";
    });
    return [
      studentId,
      e.studentName || studentId,
      ...sessionStatuses,
      e.attendedClasses || 0,
      e.totalClasses || 0,
      e.totalPlannedClasses || "—",
      `${Math.round(e.attendancePercentage || 0)}%`,
      e.eligibleForExam !== false ? "Yes" : "No",
    ];
  });

  downloadCSV(
    [header, ...rows],
    `${course.courseCode || course.courseName}_Attendance_${new Date().toISOString().slice(0, 10)}.csv`,
  );
}

function exportSessionReport(
  course,
  courseId,
  sessionId,
  sessionDate,
  enrollments,
  attendanceData,
) {
  const enrolled = Object.entries(enrollments[courseId] || {});
  const sessionAtt = attendanceData?.[courseId]?.[sessionId] || {};

  const header = [
    "Student ID",
    "Student Name",
    "Status",
    "Scan Time",
    "Attendance %",
    "Eligible",
  ];
  const rows = enrolled.map(([studentId, e]) => {
    const rec = sessionAtt[studentId];
    return [
      studentId,
      e.studentName || studentId,
      rec?.status === "present" ? "Present" : "Absent",
      rec?.scanTime ? new Date(rec.scanTime).toLocaleTimeString() : "—",
      `${Math.round(e.attendancePercentage || 0)}%`,
      e.eligibleForExam !== false ? "Yes" : "No",
    ];
  });

  downloadCSV(
    [header, ...rows],
    `${course.courseCode || course.courseName}_Session_${sessionDate}_Attendance.csv`,
  );
}

function exportAllCoursesReport(courses, enrollments) {
  const header = [
    "Course Code",
    "Course Name",
    "Status",
    "Enrolled",
    "Eligible",
    "Ineligible",
    "Avg Attendance %",
  ];
  const rows = Object.entries(courses).map(([id, c]) => {
    const enr = Object.entries(enrollments[id] || {});
    const eligible = enr.filter(([, e]) => e.eligibleForExam !== false).length;
    const avgPct =
      enr.length > 0
        ? Math.round(
            enr.reduce((a, [, e]) => a + (e.attendancePercentage || 0), 0) /
              enr.length,
          )
        : 0;
    return [
      c.courseCode || "—",
      c.courseName,
      c.status,
      enr.length,
      eligible,
      enr.length - eligible,
      `${avgPct}%`,
    ];
  });
  downloadCSV(
    [header, ...rows],
    `All_Courses_Report_${new Date().toISOString().slice(0, 10)}.csv`,
  );
}

export default function LecturerDashboard() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Data
  const [courses, setCourses] = useState({});
  const [enrollments, setEnrollments] = useState({});
  const [sessions, setSessions] = useState({});
  const [users, setUsers] = useState({});
  const [attendanceData, setAttendanceData] = useState({});

  // UI
  const [activePanel, setActivePanel] = useState("overview");
  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);

  // Report filters
  const [reportFilter, setReportFilter] = useState({
    courseId: "all",
    dateFrom: "",
    dateTo: "",
    search: "",
  });
  const [historyFilter, setHistoryFilter] = useState({
    courseId: "all",
    dateFrom: "",
    dateTo: "",
  });

  // Form
  const [form, setForm] = useState({});

  // Confirm dialog
  const [confirmDialog, setConfirmDialog] = useState(null);
  // confirmDialog: { title, message, danger, onConfirm }

  // Profile dropdown
  const [showProfile, setShowProfile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [viewSession, setViewSession] = useState(null); // { courseId, sessionId, courseName }

  // RFID / Serial
  const [serialPort, setSerialPort] = useState(null);
  const [serialConnected, setSerialConnected] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [scannedStudents, setScannedStudents] = useState([]);
  const [lastScan, setLastScan] = useState(null);
  const readerRef = useRef(null);
  const activeSessionRef = useRef(null);
  const activeCourseRef = useRef(null);
  const handleCardScanRef = useRef(null);

  // ── Auth guard ────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push("/");
        return;
      }
      const snap = await get(ref(db, `/Users/${user.uid}`));
      if (!snap.exists() || snap.val().role !== "lecturer") {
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

    const unsubCourses = onValue(ref(db, "/Courses"), (snap) => {
      const all = snap.val() || {};
      const mine = {};
      Object.entries(all).forEach(([id, c]) => {
        if (c.assignedLecturer === currentUser.uid) mine[id] = c;
      });
      setCourses(mine);
    });

    const unsubEnroll = onValue(ref(db, "/Enrollments"), (snap) => {
      setEnrollments(snap.val() || {});
    });

    const unsubSessions = onValue(ref(db, "/ClassSessions"), (snap) => {
      setSessions(snap.val() || {});
    });

    const unsubAttendance = onValue(ref(db, "/Attendance"), (snap) => {
      setAttendanceData(snap.val() || {});
    });

    const unsubUsers = onValue(ref(db, "/Users"), (snap) => {
      setUsers(snap.val() || {});
    });

    return () => {
      unsubCourses();
      unsubEnroll();
      unsubSessions();
      unsubAttendance();
      unsubUsers();
    };
  }, [authLoading, currentUser]);

  // ── Toast ─────────────────────────────────────────────
  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  // ── Derived ───────────────────────────────────────────
  const courseList = Object.entries(courses);
  const activeCourses = courseList.filter(([, c]) => c.status === "active");
  const pendingCourses = courseList.filter(([, c]) => c.status === "pending");

  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const closeModal = () => {
    setModal(null);
    setForm({});
  };

  const showConfirm = ({ title, message, danger = false, onConfirm }) =>
    setConfirmDialog({ title, message, danger, onConfirm });
  const closeConfirm = () => setConfirmDialog(null);

  // ── Start course ──────────────────────────────────────
  const startCourse = (courseId) => {
    showConfirm({
      title: "Start Course",
      message:
        "Students will be able to enroll and take attendance once this course is active.",
      onConfirm: async () => {
        await update(ref(db, `/Courses/${courseId}`), { status: "active" });
        showToast("Course started successfully!");
      },
    });
  };

  // ── End course ────────────────────────────────────────
  const endCourse = (courseId) => {
    showConfirm({
      title: "End Course Early",
      message:
        "This will permanently end the course. Students will no longer be able to take attendance. This cannot be undone.",
      danger: true,
      onConfirm: async () => {
        await update(ref(db, `/Courses/${courseId}`), {
          status: "ended",
          classToday: false,
        });
        showToast("Course ended.");
      },
    });
  };

  // ── Mark class today ──────────────────────────────────
  const markClassToday = async (courseId, currentValue) => {
    const today = new Date().toISOString().split("T")[0];

    if (!currentValue) {
      const sessionRef = push(ref(db, `/ClassSessions/${courseId}`));
      const sessionId = sessionRef.key;

      const sessionData = {
        date: today,
        markedByLecturer: true,
        createdAt: new Date().getTime(),
      };

      await set(sessionRef, sessionData);

      await update(ref(db, `/Courses/${courseId}`), {
        classToday: true,
        classTodayDate: today,
        activeSessionId: sessionId,
      });

      const enrolled = enrollments[courseId] || {};
      const updates = {};
      Object.keys(enrolled).forEach((studentId) => {
        updates[`/Attendance/${courseId}/${sessionId}/${studentId}`] = {
          status: "absent",
          scanTime: null,
          studentId,
        };
      });
      if (Object.keys(updates).length > 0) await update(ref(db), updates);

      showToast("Class session started! Students can now scan their cards.");
    } else {
      await finalizeAttendance(courseId);
    }
  };

  // ── Finalize attendance (update percentages) ──────────
  const finalizeAttendance = async (courseId) => {
    const course = courses[courseId];
    if (!course) return;
    const sessionId = course.activeSessionId;
    const enrolled = enrollments[courseId] || {};

    // Use total planned sessions over full course as denominator
    // so that missing one class doesn't cause drastic swings
    const totalPlanned = calcTotalPlanned(
      course.startDate,
      course.endDate,
      course.days || [],
    );

    const updates = {};
    for (const [studentId, enrollment] of Object.entries(enrolled)) {
      const attendSnap = await get(
        ref(db, `/Attendance/${courseId}/${sessionId}/${studentId}`),
      );
      const wasPresent =
        attendSnap.exists() && attendSnap.val().status === "present";

      const totalHeld = (enrollment.totalClasses || 0) + 1;
      const attended = (enrollment.attendedClasses || 0) + (wasPresent ? 1 : 0);
      // pct = attended / total_planned_in_entire_course
      const pct = Math.min(100, Math.round((attended / totalPlanned) * 100));
      const eligible = pct >= 50;

      updates[`/Enrollments/${courseId}/${studentId}/totalClasses`] = totalHeld;
      updates[`/Enrollments/${courseId}/${studentId}/attendedClasses`] =
        attended;
      updates[`/Enrollments/${courseId}/${studentId}/totalPlannedClasses`] =
        totalPlanned;
      updates[`/Enrollments/${courseId}/${studentId}/attendancePercentage`] =
        pct;
      updates[`/Enrollments/${courseId}/${studentId}/eligibleForExam`] =
        eligible;
    }

    await update(ref(db), updates);
    await update(ref(db, `/Courses/${courseId}`), {
      classToday: false,
      classTodayDate: "",
      activeSessionId: "",
    });

    showToast("Attendance finalized for today's session!");
  };

  // ── Extend end date ───────────────────────────────────
  const handleExtend = async () => {
    setSubmitting(true);
    try {
      if (!form.newEndDate) throw new Error("Please select a new end date.");
      await update(ref(db, `/Courses/${form.courseId}`), {
        endDate: form.newEndDate,
      });
      showToast("End date updated!");
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  // ── RFID / Web Serial ─────────────────────────────────
  const connectSerial = async () => {
    try {
      if (!("serial" in navigator)) {
        showToast("Web Serial API not supported. Use Google Chrome.", "error");
        return;
      }
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      setSerialPort(port);
      setSerialConnected(true);
      showToast("RFID reader connected!");
      readSerial(port);
    } catch (err) {
      if (err.name !== "NotFoundError")
        showToast("Could not connect to RFID reader: " + err.message, "error");
    }
  };

  const disconnectSerial = async () => {
    if (serialPort) {
      try {
        await serialPort.close();
      } catch {}
      setSerialPort(null);
    }
    setSerialConnected(false);
    setSessionActive(false);
    showToast("RFID reader disconnected.");
  };

  const readSerial = async (port) => {
    const decoder = new TextDecoderStream();
    port.readable.pipeTo(decoder.writable);
    const reader = decoder.readable.getReader();
    readerRef.current = reader;

    let buffer = "";
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop();
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith("UID:")) {
            const uid = trimmed.replace("UID:", "").trim().toUpperCase();
            handleCardScanRef.current?.(uid);
          }
        }
      }
    } catch {}
  };

  const handleCardScan = async (uid) => {
    if (!sessionActive || !activeCourseRef.current || !activeSessionRef.current)
      return;

    const courseId = activeCourseRef.current;
    const sessionId = activeSessionRef.current;
    const enrolled = enrollments[courseId] || {};

    // Build a map from school student ID → user record
    // (enrollments are keyed by school student ID, but users{} is keyed by Firebase Auth UID)
    const userByStudentId = {};
    for (const u of Object.values(users)) {
      if (u.studentId) userByStudentId[u.studentId] = u;
    }

    // Reverse-lookup: find the enrolled student whose rfidUid matches the scanned card
    const match = Object.entries(enrolled).find(
      ([enrollKey]) =>
        userByStudentId[enrollKey]?.rfidUid?.toUpperCase() === uid,
    );

    if (!match) {
      setLastScan({ uid, status: "not_enrolled", name: "Not enrolled" });
      showToast(
        `Card ${uid} is not registered to any enrolled student.`,
        "error",
      );
      return;
    }

    const [enrollKey, student] = match;
    const userRecord = userByStudentId[enrollKey];
    const studentName = userRecord?.name || student?.studentName || enrollKey;

    // Check already scanned
    const existing = await get(
      ref(db, `/Attendance/${courseId}/${sessionId}/${enrollKey}/status`),
    );
    if (existing.exists() && existing.val() === "present") {
      setLastScan({ uid, status: "already", name: studentName });
      showToast(`${studentName} already marked present.`, "error");
      return;
    }

    // Mark present (keyed by school student ID, matching how markClassToday initialised attendance)
    await update(ref(db, `/Attendance/${courseId}/${sessionId}/${enrollKey}`), {
      status: "present",
      scanTime: new Date().toISOString(),
      studentId: enrollKey,
    });

    setLastScan({ uid, status: "success", name: studentName });
    setScannedStudents((prev) => [
      {
        uid,
        name: studentName,
        time: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
    showToast(`${studentName} marked present!`);
  };
  // Always keep the ref pointing to the latest version of handleCardScan
  // so readSerial (which runs in a persistent loop) never uses a stale closure
  useEffect(() => {
    handleCardScanRef.current = handleCardScan;
  });

  const startSession = () => {
    if (!selectedCourse) {
      showToast("Please select a course first.", "error");
      return;
    }
    const course = courses[selectedCourse];
    if (!course?.activeSessionId) {
      showToast("Lecturer must mark 'Class Today' first.", "error");
      return;
    }
    activeCourseRef.current = selectedCourse;
    activeSessionRef.current = course.activeSessionId;
    setScannedStudents([]);
    setSessionActive(true);
    showToast("Attendance session started! Ask students to scan their cards.");
  };

  const stopSession = () => {
    setSessionActive(false);
    activeCourseRef.current = null;
    activeSessionRef.current = null;
    showToast("Attendance session ended.");
  };

  // ── Password reset ────────────────────────────────────────
  const handlePasswordReset = async () => {
    try {
      await sendPasswordResetEmail(auth, currentUser.email);
      showToast("Password reset email sent to " + currentUser.email);
    } catch (err) {
      showToast("Failed to send reset email: " + err.message, "error");
    }
  };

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
            Loading dashboard...
          </p>
        </div>
      </div>
    );
  }

  const panelTitles = {
    overview: {
      title: "Lecturer Dashboard",
      sub: `Welcome back, ${currentUser?.name}`,
    },
    courses: { title: "My Courses", sub: "Manage your assigned courses" },
    attendance: {
      title: "Take Attendance",
      sub: "Connect RFID reader and scan student cards",
    },
    reports: {
      title: "Attendance Reports",
      sub: "View detailed attendance for your courses",
    },
    history: {
      title: "Attendance History",
      sub: "Browse all past sessions and export records",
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
                Lecturer Portal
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
          {/* RFID status indicator */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 9,
              background: serialConnected
                ? "rgba(56,176,0,0.12)"
                : "rgba(255,255,255,0.04)",
              border: `1px solid ${serialConnected ? "rgba(56,176,0,0.25)" : "rgba(255,255,255,0.08)"}`,
              marginBottom: 10,
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            {serialConnected ? (
              <Wifi size={13} color="var(--green-light)" />
            ) : (
              <WifiOff size={13} color="var(--sidebar-text)" />
            )}
            <div
              style={{
                fontSize: 11,
                color: serialConnected
                  ? "var(--green-light)"
                  : "var(--sidebar-text)",
                fontWeight: 600,
              }}
            >
              {serialConnected ? "RFID Connected" : "RFID Disconnected"}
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
              {currentUser?.name?.[0]?.toUpperCase() || "L"}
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
                Lecturer
              </div>
            </div>
          </div>
          <button
            className="btn btn-danger btn-full btn-sm"
            style={{ gap: 8 }}
            onClick={async () => {
              await signOut(auth);
              router.push("/");
            }}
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
              alignItems: "center",
              gap: 12,
              flexShrink: 0,
            }}
          >
            {activePanel === "attendance" && !serialConnected && (
              <button
                className="btn btn-cyan"
                style={{ gap: 8 }}
                onClick={connectSerial}
              >
                <Wifi size={15} /> Connect RFID Reader
              </button>
            )}
            {activePanel === "attendance" && serialConnected && (
              <button
                className="btn btn-ghost"
                style={{ gap: 8 }}
                onClick={disconnectSerial}
              >
                <WifiOff size={15} /> Disconnect
              </button>
            )}
            {/* Profile button */}
            <div style={{ position: "relative" }}>
              {showProfile && (
                <div
                  style={{ position: "fixed", inset: 0, zIndex: 90 }}
                  onClick={() => setShowProfile(false)}
                />
              )}
              <button
                onClick={() => setShowProfile((v) => !v)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "7px 14px",
                  borderRadius: 10,
                  background: showProfile
                    ? "var(--surface-alt)"
                    : "transparent",
                  border: "1px solid var(--border)",
                  cursor: "pointer",
                  transition: "background 0.15s",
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
                    fontWeight: 700,
                    fontSize: 13,
                    color: "#fff",
                    flexShrink: 0,
                  }}
                >
                  {currentUser?.name?.[0]?.toUpperCase() || "L"}
                </div>
                <div style={{ textAlign: "left" }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {currentUser?.name}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    Lecturer
                  </div>
                </div>
                <ChevronDown
                  size={13}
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
                    top: "calc(100% + 8px)",
                    width: 300,
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 14,
                    boxShadow: "0 8px 40px rgba(0,0,0,0.35)",
                    zIndex: 100,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      padding: 20,
                      background: "var(--surface-alt)",
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 14 }}
                    >
                      <div
                        style={{
                          width: 52,
                          height: 52,
                          borderRadius: "50%",
                          background:
                            "linear-gradient(135deg, var(--cyan), var(--cyan-dark))",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 800,
                          fontSize: 20,
                          color: "#fff",
                        }}
                      >
                        {currentUser?.name?.[0]?.toUpperCase() || "L"}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontFamily: "var(--font-display)",
                            fontWeight: 700,
                            fontSize: 15,
                          }}
                        >
                          {currentUser?.name}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--text-muted)",
                            marginTop: 2,
                          }}
                        >
                          {currentUser?.email}
                        </div>
                        <span
                          className="badge badge-cyan"
                          style={{ marginTop: 4, fontSize: 10 }}
                        >
                          Lecturer
                        </span>
                      </div>
                    </div>
                    {currentUser?.department && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: "7px 10px",
                          background: "var(--cyan-bg)",
                          borderRadius: 8,
                          fontSize: 12,
                          color: "var(--text-muted)",
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Building2 size={12} /> {currentUser.department}
                      </div>
                    )}
                  </div>
                  <div style={{ padding: 8 }}>
                    {[
                      {
                        icon: User,
                        label: "My Profile",
                        sub: "View your account info",
                        action: () => {
                          setModal("profile");
                          setShowProfile(false);
                        },
                      },
                      {
                        icon: KeyRound,
                        label: "Change Password",
                        sub: "Send a reset email",
                        action: () => {
                          handlePasswordReset();
                          setShowProfile(false);
                        },
                      },
                      {
                        icon: CalendarDays,
                        label: "My Schedule",
                        sub: `${activeCourses.length} active course(s)`,
                        action: () => {
                          setActivePanel("courses");
                          setShowProfile(false);
                        },
                      },
                      {
                        icon: BarChart3,
                        label: "Reports",
                        sub: "View attendance reports",
                        action: () => {
                          setActivePanel("reports");
                          setShowProfile(false);
                        },
                      },
                    ].map(({ icon: Icon, label, sub: s, action }) => (
                      <button
                        key={label}
                        onClick={action}
                        style={{
                          width: "100%",
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: "10px 12px",
                          borderRadius: 9,
                          border: "none",
                          cursor: "pointer",
                          background: "transparent",
                          textAlign: "left",
                          color: "var(--text)",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background =
                            "var(--surface-alt)")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = "transparent")
                        }
                      >
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 9,
                            background: "var(--surface-alt)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Icon size={15} color="var(--text-muted)" />
                        </div>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>
                            {label}
                          </div>
                          <div
                            style={{ fontSize: 11, color: "var(--text-muted)" }}
                          >
                            {s}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div
                    style={{ borderTop: "1px solid var(--border)", padding: 8 }}
                  >
                    <button
                      onClick={async () => {
                        await signOut(auth);
                        router.push("/");
                      }}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 12px",
                        borderRadius: 9,
                        border: "none",
                        cursor: "pointer",
                        background: "transparent",
                        textAlign: "left",
                        color: "var(--danger)",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.background = "var(--danger-bg)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.background = "transparent")
                      }
                    >
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 9,
                          background: "var(--danger-bg)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <LogOut size={15} color="var(--danger)" />
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>
                          Sign Out
                        </div>
                        <div
                          style={{ fontSize: 11, color: "var(--text-muted)" }}
                        >
                          End your session
                        </div>
                      </div>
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
                    label: "My Courses",
                    value: courseList.length,
                    Icon: BookOpen,
                    color: "var(--cyan)",
                    bg: "var(--cyan-bg)",
                  },
                  {
                    label: "Active",
                    value: activeCourses.length,
                    Icon: Activity,
                    color: "var(--green)",
                    bg: "var(--green-bg)",
                  },
                  {
                    label: "Pending",
                    value: pendingCourses.length,
                    Icon: Clock,
                    color: "var(--yellow-dark)",
                    bg: "var(--yellow-bg)",
                  },
                  {
                    label: "Total Enrolled",
                    value: courseList.reduce(
                      (a, [id]) =>
                        a + Object.keys(enrollments[id] || {}).length,
                      0,
                    ),
                    Icon: GraduationCap,
                    color: "var(--cyan)",
                    bg: "var(--cyan-bg)",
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
                const totalEnrolled = courseChartData.reduce(
                  (a, c) => a + c.enrolled,
                  0,
                );
                const noData = totalEnrolled - totalEligible - totalIneligible;
                const pieData = [
                  { name: "Eligible", value: totalEligible, color: "#38b000" },
                  {
                    name: "Ineligible",
                    value: totalIneligible,
                    color: "#e63946",
                  },
                  noData > 0
                    ? {
                        name: "No Sessions Yet",
                        value: noData,
                        color: "#64748b",
                      }
                    : null,
                ]
                  .filter(Boolean)
                  .filter((d) => d.value > 0);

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
                        Enrollment &amp; Eligibility by Course
                      </div>
                      <p
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted)",
                          marginBottom: 16,
                        }}
                      >
                        Students enrolled, eligible and ineligible per course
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
                          />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar
                            dataKey="enrolled"
                            name="Enrolled"
                            fill="#48cae4"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="eligible"
                            name="Eligible"
                            fill="#38b000"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="ineligible"
                            name="Ineligible"
                            fill="#e63946"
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
                        Across all your courses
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

              {/* Courses quick view */}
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
                    My Courses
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
                        <th>Status</th>
                        <th>Class Today</th>
                        <th>Enrolled</th>
                        <th>Start</th>
                        <th>End</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courseList.slice(0, 5).map(([id, c]) => (
                        <tr key={id}>
                          <td>
                            <div style={{ fontWeight: 500 }}>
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
                          </td>
                          <td>
                            <StatusBadge status={c.status} />
                          </td>
                          <td>
                            {c.status === "active" ? (
                              <span
                                className={`badge ${c.classToday ? "badge-green" : "badge-gray"}`}
                              >
                                {c.classToday ? "Yes" : "No"}
                              </span>
                            ) : (
                              <span className="badge badge-gray">—</span>
                            )}
                          </td>
                          <td>{Object.keys(enrollments[id] || {}).length}</td>
                          <td style={{ fontSize: 13 }}>{c.startDate}</td>
                          <td style={{ fontSize: 13 }}>{c.endDate}</td>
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
                            No courses assigned yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── My Courses ── */}
          {activePanel === "courses" && (
            <div
              className="fade-in"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                gap: 16,
              }}
            >
              {courseList.map(([id, c]) => {
                const enrolled = Object.keys(enrollments[id] || {}).length;
                const today = new Date().toISOString().split("T")[0];
                return (
                  <div key={id} className="card" style={{ padding: 20 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        marginBottom: 14,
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
                            style={{ fontSize: 11, color: "var(--text-muted)" }}
                          >
                            {c.courseCode}
                          </div>
                        )}
                      </div>
                      <StatusBadge status={c.status} />
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 8,
                        marginBottom: 14,
                      }}
                    >
                      {[
                        { label: "Enrolled", value: enrolled },
                        {
                          label: "Days",
                          value: (c.days || []).join(", ") || "—",
                        },
                        {
                          label: "Time",
                          value: `${c.startTime} - ${c.endTime}`,
                        },
                        { label: "End Date", value: c.endDate },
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
                    {c.enrollmentKey && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "8px 12px",
                          borderRadius: 8,
                          background: "var(--yellow-bg)",
                          border: "1px solid rgba(252,200,0,0.35)",
                          marginBottom: 14,
                          gap: 10,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 10,
                              color: "var(--text-muted)",
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                              marginBottom: 2,
                            }}
                          >
                            Enrollment Key
                          </div>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: "var(--yellow-dark)",
                              fontFamily: "monospace",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {c.enrollmentKey}
                          </div>
                        </div>
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ flexShrink: 0, gap: 6, fontSize: 12 }}
                          onClick={() => {
                            navigator.clipboard.writeText(c.enrollmentKey);
                            showToast("Enrollment key copied!");
                          }}
                        >
                          <Copy size={13} /> Copy
                        </button>
                      </div>
                    )}

                    {/* Class today indicator */}
                    {c.status === "active" && (
                      <div
                        style={{
                          padding: "8px 12px",
                          borderRadius: 8,
                          background:
                            c.classToday && c.classTodayDate === today
                              ? "var(--green-bg)"
                              : "var(--surface-alt)",
                          border: `1px solid ${c.classToday && c.classTodayDate === today ? "var(--green)" : "var(--border)"}`,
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
                              color: "var(--text-muted)",
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                            }}
                          >
                            Class Today
                          </div>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 600,
                              color:
                                c.classToday && c.classTodayDate === today
                                  ? "var(--green-dark)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {c.classToday && c.classTodayDate === today
                              ? "Active session"
                              : "No session yet"}
                          </div>
                        </div>
                        <button
                          className={`btn btn-sm ${c.classToday && c.classTodayDate === today ? "btn-danger" : "btn-primary"}`}
                          onClick={() =>
                            markClassToday(
                              id,
                              c.classToday && c.classTodayDate === today,
                            )
                          }
                        >
                          {c.classToday && c.classTodayDate === today
                            ? "End Session"
                            : "Start Session"}
                        </button>
                      </div>
                    )}

                    {/* Actions */}
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {c.status === "pending" && (
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ gap: 6 }}
                          onClick={() => startCourse(id)}
                        >
                          <Play size={13} /> Start Course
                        </button>
                      )}
                      {c.status === "active" && (
                        <>
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ gap: 6 }}
                            onClick={() => {
                              setModal("extend");
                              setForm({
                                courseId: id,
                                currentEndDate: c.endDate,
                              });
                            }}
                          >
                            <CalendarDays size={13} /> Extend
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ gap: 6 }}
                            onClick={() => {
                              setActivePanel("attendance");
                              setSelectedCourse(id);
                            }}
                          >
                            <Radio size={13} /> Take Attendance
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            style={{ gap: 6 }}
                            onClick={() => endCourse(id)}
                          >
                            <Square size={13} /> End Course
                          </button>
                        </>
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
                      background: "var(--cyan-bg)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      margin: "0 auto 18px",
                    }}
                  >
                    <BookOpen size={28} color="var(--cyan)" strokeWidth={1.5} />
                  </div>
                  <p>No courses assigned yet. Contact your HOD.</p>
                </div>
              )}
            </div>
          )}

          {/* ── Take Attendance ── */}
          {activePanel === "attendance" && (
            <div className="fade-in">
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 24,
                }}
              >
                {/* Left — controls */}
                <div>
                  {/* Step 1 — select course */}
                  <div
                    className="card"
                    style={{ padding: 20, marginBottom: 16 }}
                  >
                    <div
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: 15,
                        marginBottom: 4,
                      }}
                    >
                      Step 1 — Select Course
                    </div>
                    <p
                      style={{
                        fontSize: 13,
                        color: "var(--text-muted)",
                        marginBottom: 14,
                      }}
                    >
                      Select the course you are teaching right now
                    </p>
                    <select
                      className="form-select"
                      value={selectedCourse || ""}
                      onChange={(e) => setSelectedCourse(e.target.value)}
                      disabled={sessionActive}
                    >
                      <option value="">Select a course...</option>
                      {activeCourses.map(([id, c]) => (
                        <option key={id} value={id}>
                          {c.courseName}
                        </option>
                      ))}
                    </select>
                    {activeCourses.length === 0 && (
                      <p
                        style={{
                          fontSize: 12,
                          color: "var(--danger)",
                          marginTop: 8,
                        }}
                      >
                        No active courses. Go to My Courses and start a course
                        first.
                      </p>
                    )}
                  </div>

                  {/* Step 2 — mark class today */}
                  {selectedCourse && courses[selectedCourse] && (
                    <div
                      className="card"
                      style={{ padding: 20, marginBottom: 16 }}
                    >
                      <div
                        style={{
                          fontFamily: "var(--font-display)",
                          fontWeight: 700,
                          fontSize: 15,
                          marginBottom: 4,
                        }}
                      >
                        Step 2 — Mark Class Today
                      </div>
                      <p
                        style={{
                          fontSize: 13,
                          color: "var(--text-muted)",
                          marginBottom: 14,
                        }}
                      >
                        You must start a session before scanning cards
                      </p>
                      {(() => {
                        const c = courses[selectedCourse];
                        const today = new Date().toISOString().split("T")[0];
                        const hasSession =
                          c.classToday && c.classTodayDate === today;
                        return (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              padding: "12px 16px",
                              borderRadius: 8,
                              background: hasSession
                                ? "var(--green-bg)"
                                : "var(--surface-alt)",
                              border: `1px solid ${hasSession ? "var(--green)" : "var(--border)"}`,
                            }}
                          >
                            <div>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color: hasSession
                                    ? "var(--green-dark)"
                                    : "var(--text)",
                                }}
                              >
                                {hasSession ? (
                                  <span
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 6,
                                    }}
                                  >
                                    <CheckCircle2
                                      size={14}
                                      color="var(--green-dark)"
                                    />{" "}
                                    Session active
                                  </span>
                                ) : (
                                  "No session started"
                                )}
                              </div>
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "var(--text-muted)",
                                  marginTop: 2,
                                }}
                              >
                                {today}
                              </div>
                            </div>
                            <button
                              className={`btn btn-sm ${hasSession ? "btn-danger" : "btn-primary"}`}
                              onClick={() =>
                                markClassToday(selectedCourse, hasSession)
                              }
                              disabled={sessionActive}
                            >
                              {hasSession ? "End Session" : "Start Session"}
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Step 3 — connect reader */}
                  <div
                    className="card"
                    style={{ padding: 20, marginBottom: 16 }}
                  >
                    <div
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: 15,
                        marginBottom: 4,
                      }}
                    >
                      Step 3 — Connect RFID Reader
                    </div>
                    <p
                      style={{
                        fontSize: 13,
                        color: "var(--text-muted)",
                        marginBottom: 14,
                      }}
                    >
                      Plug your RC522 into USB and click connect.{" "}
                      <strong>Chrome only.</strong>
                    </p>
                    <div
                      style={{ display: "flex", gap: 10, alignItems: "center" }}
                    >
                      <div
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          background: serialConnected
                            ? "var(--green)"
                            : "var(--danger)",
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          fontSize: 13,
                          color: serialConnected
                            ? "var(--green-dark)"
                            : "var(--text-muted)",
                        }}
                      >
                        {serialConnected
                          ? "RFID Reader Connected"
                          : "Not connected"}
                      </span>
                      {!serialConnected ? (
                        <button
                          className="btn btn-cyan btn-sm"
                          onClick={connectSerial}
                        >
                          Connect
                        </button>
                      ) : (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={disconnectSerial}
                        >
                          Disconnect
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Step 4 — start/stop scanning */}
                  <div className="card" style={{ padding: 20 }}>
                    <div
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: 15,
                        marginBottom: 4,
                      }}
                    >
                      Step 4 — Start Scanning
                    </div>
                    <p
                      style={{
                        fontSize: 13,
                        color: "var(--text-muted)",
                        marginBottom: 14,
                      }}
                    >
                      Ask students to tap their RFID cards one by one
                    </p>
                    {!sessionActive ? (
                      <button
                        className="btn btn-primary btn-full"
                        style={{ gap: 8 }}
                        onClick={startSession}
                        disabled={!serialConnected || !selectedCourse}
                      >
                        <Play size={14} /> Start Attendance Scanning
                      </button>
                    ) : (
                      <button
                        className="btn btn-danger btn-full"
                        style={{ gap: 8 }}
                        onClick={stopSession}
                      >
                        <Square size={14} /> Stop Scanning
                      </button>
                    )}
                    {!serialConnected && (
                      <p
                        style={{
                          fontSize: 11,
                          color: "var(--danger)",
                          marginTop: 8,
                        }}
                      >
                        Connect the RFID reader first.
                      </p>
                    )}
                  </div>
                </div>

                {/* Right — scan results */}
                <div>
                  {/* Last scan status */}
                  <div
                    className="card"
                    style={{ padding: 20, marginBottom: 16 }}
                  >
                    <div
                      style={{
                        fontFamily: "var(--font-display)",
                        fontWeight: 700,
                        fontSize: 15,
                        marginBottom: 14,
                      }}
                    >
                      Last Scan
                    </div>
                    {lastScan ? (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 14,
                          padding: "16px",
                          borderRadius: 10,
                          background:
                            lastScan.status === "success"
                              ? "var(--green-bg)"
                              : "var(--danger-bg)",
                          border: `1px solid ${lastScan.status === "success" ? "var(--green)" : "#fecaca"}`,
                        }}
                      >
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: "50%",
                            flexShrink: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background:
                              lastScan.status === "success"
                                ? "var(--green-bg)"
                                : "var(--danger-bg)",
                          }}
                        >
                          {lastScan.status === "success" ? (
                            <CheckCircle2 size={26} color="var(--green-dark)" />
                          ) : lastScan.status === "already" ? (
                            <AlertTriangle size={26} color="var(--warning)" />
                          ) : (
                            <XCircle size={26} color="var(--danger)" />
                          )}
                        </div>
                        <div>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: 15,
                              color:
                                lastScan.status === "success"
                                  ? "var(--green-dark)"
                                  : "var(--danger)",
                            }}
                          >
                            {lastScan.status === "success"
                              ? "Present!"
                              : lastScan.status === "already"
                                ? "Already scanned"
                                : "Not enrolled"}
                          </div>
                          <div
                            style={{ fontSize: 13, color: "var(--text-muted)" }}
                          >
                            {lastScan.name}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "var(--text-faint)",
                              fontFamily: "monospace",
                            }}
                          >
                            {lastScan.uid}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          textAlign: "center",
                          padding: "24px",
                          color: "var(--text-muted)",
                          fontSize: 13,
                        }}
                      >
                        {sessionActive
                          ? "Waiting for card scan..."
                          : "Start a session to begin scanning"}
                      </div>
                    )}
                  </div>

                  {/* Scanned students list */}
                  <div className="card" style={{ padding: 20 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 14,
                      }}
                    >
                      <div
                        style={{
                          fontFamily: "var(--font-display)",
                          fontWeight: 700,
                          fontSize: 15,
                        }}
                      >
                        Present ({scannedStudents.length})
                      </div>
                      {sessionActive && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <div
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: "50%",
                              background: "var(--green)",
                              animation: "pulse 1s infinite",
                            }}
                          />
                          <span
                            style={{
                              fontSize: 12,
                              color: "var(--green-dark)",
                              fontWeight: 600,
                            }}
                          >
                            Live
                          </span>
                        </div>
                      )}
                    </div>
                    <div style={{ maxHeight: 400, overflowY: "auto" }}>
                      {scannedStudents.map((s, i) => (
                        <div
                          key={i}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "10px 12px",
                            borderRadius: 8,
                            marginBottom: 6,
                            background: "var(--green-bg)",
                            border: "1px solid var(--green-light)",
                          }}
                        >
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
                                background: "var(--green)",
                                color: "#fff",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: 700,
                                fontSize: 13,
                              }}
                            >
                              {s.name?.[0]?.toUpperCase() || "?"}
                            </div>
                            <div>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color: "var(--green-dark)",
                                }}
                              >
                                {s.name}
                              </div>
                              <div
                                style={{
                                  fontSize: 11,
                                  color: "var(--text-muted)",
                                  fontFamily: "monospace",
                                }}
                              >
                                {s.uid}
                              </div>
                            </div>
                          </div>
                          <div
                            style={{ fontSize: 11, color: "var(--text-muted)" }}
                          >
                            {s.time}
                          </div>
                        </div>
                      ))}
                      {scannedStudents.length === 0 && (
                        <div
                          style={{
                            textAlign: "center",
                            padding: 32,
                            color: "var(--text-muted)",
                            fontSize: 13,
                          }}
                        >
                          No students scanned yet
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Reports ── */}
          {activePanel === "reports" && (
            <div className="fade-in">
              {/* Export all courses summary */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginBottom: 16,
                }}
              >
                <button
                  className="btn btn-ghost"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 13,
                  }}
                  onClick={() => exportAllCoursesReport(courses, enrollments)}
                >
                  <Download size={14} /> Export All Courses Summary
                </button>
              </div>

              {courseList.map(([courseId, c]) => {
                const enrolled = Object.entries(enrollments[courseId] || {});
                const eligible = enrolled.filter(
                  ([, e]) => e.eligibleForExam !== false,
                ).length;
                const ineligible = enrolled.length - eligible;
                const avgPct =
                  enrolled.length > 0
                    ? Math.round(
                        enrolled.reduce(
                          (a, [, e]) => a + (e.attendancePercentage || 0),
                          0,
                        ) / enrolled.length,
                      )
                    : 0;
                const courseSessions = Object.entries(
                  sessions[courseId] || {},
                ).sort((a, b) =>
                  (a[1].date || "").localeCompare(b[1].date || ""),
                );

                return (
                  <div
                    key={courseId}
                    className="card"
                    style={{ marginBottom: 20, overflow: "hidden" }}
                  >
                    {/* Header */}
                    <div
                      style={{
                        padding: "16px 24px",
                        borderBottom: "1px solid var(--border)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        background: "var(--surface-alt)",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontFamily: "var(--font-display)",
                            fontWeight: 700,
                            fontSize: 16,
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
                          {c.courseCode} · {(c.days || []).join(", ")} ·{" "}
                          {c.startTime}–{c.endTime}
                        </div>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <div style={{ textAlign: "right" }}>
                          <div
                            style={{ fontSize: 11, color: "var(--text-muted)" }}
                          >
                            Avg Attendance
                          </div>
                          <div
                            style={{
                              fontFamily: "var(--font-display)",
                              fontSize: 22,
                              fontWeight: 800,
                              color:
                                avgPct >= 75
                                  ? "var(--green)"
                                  : avgPct >= 50
                                    ? "var(--yellow-dark)"
                                    : "var(--danger)",
                            }}
                          >
                            {avgPct}%
                          </div>
                        </div>
                        <StatusBadge status={c.status} />
                        <button
                          className="btn btn-ghost"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: 12,
                          }}
                          onClick={() =>
                            exportCourseReport(
                              c,
                              courseId,
                              enrollments,
                              sessions,
                              attendanceData,
                            )
                          }
                          title="Export full attendance CSV"
                        >
                          <Download size={13} /> Attendance CSV
                        </button>
                        <button
                          className="btn btn-ghost"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: 12,
                          }}
                          onClick={() => {
                            const enr = Object.entries(
                              enrollments[courseId] || {},
                            );
                            const rows = [
                              [
                                "Student ID",
                                "Student Name",
                                "Attendance %",
                                "Status",
                              ],
                            ];
                            enr.forEach(([sid, e]) => {
                              rows.push([
                                sid,
                                e.studentName || sid,
                                `${Math.round(e.attendancePercentage || 0)}%`,
                                e.eligibleForExam !== false
                                  ? "Eligible"
                                  : "Ineligible",
                              ]);
                            });
                            downloadCSV(
                              rows,
                              `${c.courseCode || c.courseName}_Eligibility_${new Date().toISOString().slice(0, 10)}.csv`,
                            );
                          }}
                          title="Export eligibility list"
                        >
                          <FileText size={13} /> Eligibility CSV
                        </button>
                      </div>
                    </div>

                    {/* Stats row */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(4,1fr)",
                        borderBottom: "1px solid var(--border)",
                      }}
                    >
                      {[
                        {
                          label: "Enrolled",
                          value: enrolled.length,
                          color: "var(--cyan)",
                        },
                        {
                          label: "Sessions Held",
                          value: courseSessions.length,
                          color: "var(--text)",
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
                            padding: "16px 24px",
                            borderRight: "1px solid var(--border)",
                            textAlign: "center",
                          }}
                        >
                          <div
                            style={{
                              fontFamily: "var(--font-display)",
                              fontSize: 26,
                              fontWeight: 800,
                              color: s.color,
                            }}
                          >
                            {s.value}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "var(--text-muted)",
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                            }}
                          >
                            {s.label}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Student breakdown */}
                    <div style={{ padding: "0 0 8px" }}>
                      {enrolled.map(([studentId, e]) => (
                        <div
                          key={studentId}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 200px 100px",
                            alignItems: "center",
                            gap: 16,
                            padding: "12px 24px",
                            borderBottom: "1px solid var(--border)",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 14, fontWeight: 500 }}>
                              {e.studentName || studentId}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: "var(--text-muted)",
                                fontFamily: "monospace",
                              }}
                            >
                              {studentId}
                            </div>
                          </div>
                          <PctBar
                            pct={Math.round(e.attendancePercentage || 0)}
                          />
                          <div style={{ textAlign: "right" }}>
                            <span
                              className={`badge ${e.eligibleForExam !== false ? "badge-green" : "badge-red"}`}
                              style={{ fontSize: 10 }}
                            >
                              {e.eligibleForExam !== false
                                ? "Eligible"
                                : "Ineligible"}
                            </span>
                            <div
                              style={{
                                fontSize: 10,
                                color: "var(--text-muted)",
                                marginTop: 4,
                              }}
                            >
                              {e.attendedClasses || 0}/
                              {e.totalPlannedClasses || e.totalClasses || 0}{" "}
                              sessions
                            </div>
                          </div>
                        </div>
                      ))}
                      {enrolled.length === 0 && (
                        <div
                          style={{
                            textAlign: "center",
                            padding: 32,
                            color: "var(--text-muted)",
                            fontSize: 13,
                          }}
                        >
                          No students enrolled yet.
                        </div>
                      )}
                    </div>

                    {/* Session history per course */}
                    {courseSessions.length > 0 && (
                      <div
                        style={{
                          borderTop: "1px solid var(--border)",
                          padding: "12px 24px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: "var(--text-muted)",
                            marginBottom: 8,
                            textTransform: "uppercase",
                            letterSpacing: "0.5px",
                          }}
                        >
                          Session History ({courseSessions.length} sessions)
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          {courseSessions.map(([sessionId, s]) => {
                            const sessionAtt =
                              attendanceData?.[courseId]?.[sessionId] || {};
                            const present = Object.values(sessionAtt).filter(
                              (r) => r.status === "present",
                            ).length;
                            const total = enrolled.length;
                            const absentCount = total - present;
                            return (
                              <div
                                key={sessionId}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  padding: "8px 12px",
                                  background: "var(--surface-alt)",
                                  borderRadius: 8,
                                  border: "1px solid var(--border)",
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 12,
                                  }}
                                >
                                  <div
                                    style={{ fontSize: 13, fontWeight: 600 }}
                                  >
                                    {s.date || "—"}
                                  </div>
                                  <span
                                    className="badge badge-green"
                                    style={{ fontSize: 10 }}
                                  >
                                    {present} Present
                                  </span>
                                  <span
                                    className="badge badge-red"
                                    style={{ fontSize: 10 }}
                                  >
                                    {absentCount} Absent
                                  </span>
                                </div>
                                <div style={{ display: "flex", gap: 8 }}>
                                  <button
                                    className="btn btn-ghost"
                                    style={{
                                      fontSize: 11,
                                      padding: "4px 10px",
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 4,
                                    }}
                                    onClick={() =>
                                      setViewSession({
                                        courseId,
                                        sessionId,
                                        date: s.date,
                                        courseName: c.courseName,
                                        attendance: sessionAtt,
                                      })
                                    }
                                  >
                                    <Eye size={12} /> View
                                  </button>
                                  <button
                                    className="btn btn-ghost"
                                    style={{
                                      fontSize: 11,
                                      padding: "4px 10px",
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 4,
                                    }}
                                    onClick={() =>
                                      exportSessionReport(
                                        c,
                                        courseId,
                                        sessionId,
                                        s.date,
                                        enrollments,
                                        attendanceData,
                                      )
                                    }
                                  >
                                    <Download size={12} /> Export
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {courseList.length === 0 && (
                <div
                  style={{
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
                      background: "var(--cyan-bg)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      margin: "0 auto 18px",
                    }}
                  >
                    <BarChart3
                      size={28}
                      color="var(--cyan)"
                      strokeWidth={1.5}
                    />
                  </div>
                  <p>No courses assigned yet.</p>
                </div>
              )}
            </div>
          )}

          {/* ── Attendance History ── */}
          {activePanel === "history" && (
            <div className="fade-in">
              {/* Filters */}
              <div
                className="card"
                style={{ padding: "16px 20px", marginBottom: 20 }}
              >
                <div
                  style={{
                    display: "flex",
                    gap: 12,
                    flexWrap: "wrap",
                    alignItems: "flex-end",
                  }}
                >
                  <div style={{ flex: "1 1 180px" }}>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted)",
                        marginBottom: 6,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                      }}
                    >
                      Course
                    </div>
                    <select
                      className="form-input"
                      style={{ padding: "8px 12px", fontSize: 13 }}
                      value={historyFilter.courseId}
                      onChange={(e) =>
                        setHistoryFilter((f) => ({
                          ...f,
                          courseId: e.target.value,
                        }))
                      }
                    >
                      <option value="all">All Courses</option>
                      {courseList.map(([id, c]) => (
                        <option key={id} value={id}>
                          {c.courseName} ({c.courseCode})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div style={{ flex: "1 1 150px" }}>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted)",
                        marginBottom: 6,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                      }}
                    >
                      From
                    </div>
                    <input
                      className="form-input"
                      type="date"
                      style={{ padding: "8px 12px", fontSize: 13 }}
                      value={historyFilter.dateFrom}
                      onChange={(e) =>
                        setHistoryFilter((f) => ({
                          ...f,
                          dateFrom: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div style={{ flex: "1 1 150px" }}>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted)",
                        marginBottom: 6,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                      }}
                    >
                      To
                    </div>
                    <input
                      className="form-input"
                      type="date"
                      style={{ padding: "8px 12px", fontSize: 13 }}
                      value={historyFilter.dateTo}
                      onChange={(e) =>
                        setHistoryFilter((f) => ({
                          ...f,
                          dateTo: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <button
                    className="btn btn-ghost"
                    style={{
                      height: 38,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 13,
                    }}
                    onClick={() =>
                      setHistoryFilter({
                        courseId: "all",
                        dateFrom: "",
                        dateTo: "",
                      })
                    }
                  >
                    Clear Filters
                  </button>
                  <button
                    className="btn btn-primary"
                    style={{
                      height: 38,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 13,
                    }}
                    onClick={() => {
                      // Export all filtered sessions combined
                      const exportRows = [
                        [
                          "Date",
                          "Course Code",
                          "Course Name",
                          "Student ID",
                          "Student Name",
                          "Status",
                          "Scan Time",
                        ],
                      ];
                      courseList.forEach(([courseId, c]) => {
                        if (
                          historyFilter.courseId !== "all" &&
                          historyFilter.courseId !== courseId
                        )
                          return;
                        const enrolled = Object.entries(
                          enrollments[courseId] || {},
                        );
                        Object.entries(sessions[courseId] || {}).forEach(
                          ([sessionId, s]) => {
                            const date = s.date || "";
                            if (
                              historyFilter.dateFrom &&
                              date < historyFilter.dateFrom
                            )
                              return;
                            if (
                              historyFilter.dateTo &&
                              date > historyFilter.dateTo
                            )
                              return;
                            const sessionAtt =
                              attendanceData?.[courseId]?.[sessionId] || {};
                            enrolled.forEach(([studentId, e]) => {
                              const rec = sessionAtt[studentId];
                              exportRows.push([
                                date,
                                c.courseCode || "—",
                                c.courseName,
                                studentId,
                                e.studentName || studentId,
                                rec?.status === "present"
                                  ? "Present"
                                  : "Absent",
                                rec?.scanTime
                                  ? new Date(rec.scanTime).toLocaleString()
                                  : "—",
                              ]);
                            });
                          },
                        );
                      });
                      downloadCSV(
                        exportRows,
                        `Attendance_History_${new Date().toISOString().slice(0, 10)}.csv`,
                      );
                    }}
                  >
                    <Download size={14} /> Export Filtered
                  </button>
                </div>
              </div>

              {/* Session timeline */}
              {(() => {
                const allSessions = [];
                courseList.forEach(([courseId, c]) => {
                  if (
                    historyFilter.courseId !== "all" &&
                    historyFilter.courseId !== courseId
                  )
                    return;
                  Object.entries(sessions[courseId] || {}).forEach(
                    ([sessionId, s]) => {
                      const date = s.date || "";
                      if (
                        historyFilter.dateFrom &&
                        date < historyFilter.dateFrom
                      )
                        return;
                      if (historyFilter.dateTo && date > historyFilter.dateTo)
                        return;
                      allSessions.push({
                        courseId,
                        sessionId,
                        date,
                        course: c,
                        session: s,
                      });
                    },
                  );
                });
                allSessions.sort((a, b) => b.date.localeCompare(a.date));

                if (allSessions.length === 0) {
                  return (
                    <div
                      style={{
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
                          background: "var(--cyan-bg)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          margin: "0 auto 18px",
                        }}
                      >
                        <History
                          size={28}
                          color="var(--cyan)"
                          strokeWidth={1.5}
                        />
                      </div>
                      <p>No sessions found for the selected filters.</p>
                    </div>
                  );
                }

                return (
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted)",
                        marginBottom: 12,
                      }}
                    >
                      {allSessions.length} session
                      {allSessions.length !== 1 ? "s" : ""} found
                    </div>
                    {allSessions.map(
                      ({
                        courseId,
                        sessionId,
                        date,
                        course: c,
                        session: s,
                      }) => {
                        const enrolled = Object.entries(
                          enrollments[courseId] || {},
                        );
                        const sessionAtt =
                          attendanceData?.[courseId]?.[sessionId] || {};
                        const present = Object.values(sessionAtt).filter(
                          (r) => r.status === "present",
                        ).length;
                        const absent = enrolled.length - present;
                        const pct =
                          enrolled.length > 0
                            ? Math.round((present / enrolled.length) * 100)
                            : 0;
                        return (
                          <div
                            key={`${courseId}-${sessionId}`}
                            className="card"
                            style={{
                              padding: "16px 20px",
                              marginBottom: 12,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 16,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 16,
                              }}
                            >
                              <div
                                style={{
                                  width: 48,
                                  height: 48,
                                  borderRadius: 12,
                                  background: "var(--cyan-bg)",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                              >
                                <History size={20} color="var(--cyan)" />
                              </div>
                              <div>
                                <div style={{ fontWeight: 600, fontSize: 15 }}>
                                  {date || "—"}
                                </div>
                                <div
                                  style={{
                                    fontSize: 12,
                                    color: "var(--text-muted)",
                                    marginTop: 2,
                                  }}
                                >
                                  {c.courseName} · {c.courseCode}
                                </div>
                              </div>
                            </div>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 16,
                              }}
                            >
                              <div style={{ textAlign: "center" }}>
                                <div
                                  style={{
                                    fontFamily: "var(--font-display)",
                                    fontSize: 20,
                                    fontWeight: 800,
                                    color:
                                      pct >= 50
                                        ? "var(--green)"
                                        : "var(--danger)",
                                  }}
                                >
                                  {pct}%
                                </div>
                                <div
                                  style={{
                                    fontSize: 10,
                                    color: "var(--text-muted)",
                                  }}
                                >
                                  Attendance
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: 6 }}>
                                <span
                                  className="badge badge-green"
                                  style={{ fontSize: 10 }}
                                >
                                  {present} Present
                                </span>
                                <span
                                  className="badge badge-red"
                                  style={{ fontSize: 10 }}
                                >
                                  {absent} Absent
                                </span>
                              </div>
                              <button
                                className="btn btn-ghost"
                                style={{
                                  fontSize: 12,
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 5,
                                }}
                                onClick={() =>
                                  setViewSession({
                                    courseId,
                                    sessionId,
                                    date,
                                    courseName: c.courseName,
                                    attendance: sessionAtt,
                                  })
                                }
                              >
                                <Eye size={13} /> View
                              </button>
                              <button
                                className="btn btn-ghost"
                                style={{
                                  fontSize: 12,
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 5,
                                }}
                                onClick={() =>
                                  exportSessionReport(
                                    c,
                                    courseId,
                                    sessionId,
                                    date,
                                    enrollments,
                                    attendanceData,
                                  )
                                }
                              >
                                <Download size={13} /> Export
                              </button>
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>

      {/* ── Confirm Dialog ── */}
      {confirmDialog && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && closeConfirm()}
        >
          <div className="modal" style={{ maxWidth: 420 }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 16,
                marginBottom: 20,
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: confirmDialog.danger
                    ? "var(--danger-bg)"
                    : "var(--cyan-bg)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {confirmDialog.danger ? (
                  <AlertTriangle size={22} color="var(--danger)" />
                ) : (
                  <CheckCircle2 size={22} color="var(--cyan)" />
                )}
              </div>
              <div>
                <h3
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 18,
                    fontWeight: 700,
                    marginBottom: 6,
                  }}
                >
                  {confirmDialog.title}
                </h3>
                <p
                  style={{
                    fontSize: 14,
                    color: "var(--text-muted)",
                    lineHeight: 1.6,
                  }}
                >
                  {confirmDialog.message}
                </p>
              </div>
            </div>
            <div
              style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}
            >
              <button
                className="btn btn-ghost"
                style={{ minWidth: 90 }}
                onClick={closeConfirm}
              >
                Cancel
              </button>
              <button
                className={`btn ${confirmDialog.danger ? "btn-danger" : "btn-primary"}`}
                style={{ minWidth: 110 }}
                onClick={() => {
                  confirmDialog.onConfirm();
                  closeConfirm();
                }}
              >
                {confirmDialog.danger ? "Yes, End It" : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Extend Modal ── */}
      {modal === "extend" && (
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
                onClick={handleExtend}
                disabled={submitting}
                style={{ flex: 2 }}
              >
                {submitting ? (
                  <>
                    <span className="spinner" /> Saving...
                  </>
                ) : (
                  "Save →"
                )}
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

      {/* ── Profile Modal ── */}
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
                    "linear-gradient(135deg, var(--cyan), var(--cyan-dark))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: 24,
                  color: "#fff",
                  flexShrink: 0,
                }}
              >
                {currentUser?.name?.[0]?.toUpperCase() || "L"}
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
                  className="badge badge-cyan"
                  style={{ marginTop: 6, fontSize: 11 }}
                >
                  Lecturer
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
                { label: "Email Address", value: currentUser?.email },
                { label: "Department", value: currentUser?.department || "—" },
                { label: "Role", value: "Lecturer" },
                { label: "Active Courses", value: activeCourses.length },
                {
                  label: "Total Students Taught",
                  value: courseList.reduce(
                    (a, [id]) => a + Object.keys(enrollments[id] || {}).length,
                    0,
                  ),
                },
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
                onClick={() => {
                  handlePasswordReset();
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

      {/* ── Session Detail Modal ── */}
      {viewSession && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setViewSession(null)}
        >
          <div className="modal" style={{ maxWidth: 600 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 20,
              }}
            >
              <div>
                <h3
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 18,
                    fontWeight: 700,
                  }}
                >
                  {viewSession.courseName}
                </h3>
                <p
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  Session: {viewSession.date}
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  className="btn btn-ghost btn-sm"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    fontSize: 12,
                  }}
                  onClick={() => {
                    const c = courses[viewSession.courseId] || {
                      courseName: viewSession.courseName,
                    };
                    exportSessionReport(
                      c,
                      viewSession.courseId,
                      viewSession.sessionId,
                      viewSession.date,
                      enrollments,
                      attendanceData,
                    );
                  }}
                >
                  <Download size={13} /> Export CSV
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setViewSession(null)}
                >
                  ✕
                </button>
              </div>
            </div>
            <div style={{ maxHeight: 420, overflowY: "auto" }}>
              {(() => {
                const enrolled = Object.entries(
                  enrollments[viewSession.courseId] || {},
                );
                const att = viewSession.attendance || {};
                // Merge: enrolled students with their attendance status
                const allStudents =
                  enrolled.length > 0
                    ? enrolled.map(([sid, e]) => [
                        sid,
                        att[sid] || { status: "absent" },
                        e.studentName,
                      ])
                    : Object.entries(att).map(([sid, r]) => [sid, r, null]);
                return allStudents.map(([sid, record, studentName]) => (
                  <div
                    key={sid}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "10px 14px",
                      borderRadius: 8,
                      marginBottom: 6,
                      background:
                        record.status === "present"
                          ? "var(--green-bg)"
                          : "var(--surface-alt)",
                      border: `1px solid ${record.status === "present" ? "var(--green-light)" : "var(--border)"}`,
                    }}
                  >
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 12 }}
                    >
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: "50%",
                          flexShrink: 0,
                          background:
                            record.status === "present"
                              ? "var(--green)"
                              : "var(--surface-alt)",
                          color:
                            record.status === "present"
                              ? "#fff"
                              : "var(--text-muted)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 700,
                          fontSize: 13,
                        }}
                      >
                        {record.status === "present" ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <XCircle size={16} />
                        )}
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>
                          {studentName ||
                            enrollments[viewSession.courseId]?.[sid]
                              ?.studentName ||
                            sid}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: "var(--text-muted)",
                            fontFamily: "monospace",
                          }}
                        >
                          {sid}
                        </div>
                        {record.scanTime && (
                          <div
                            style={{ fontSize: 11, color: "var(--text-muted)" }}
                          >
                            Scanned:{" "}
                            {new Date(record.scanTime).toLocaleTimeString()}
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`badge ${record.status === "present" ? "badge-green" : "badge-red"}`}
                    >
                      {record.status === "present" ? "Present" : "Absent"}
                    </span>
                  </div>
                ));
              })()}
              {Object.keys(
                enrollments[viewSession.courseId] ||
                  viewSession.attendance ||
                  {},
              ).length === 0 && (
                <div
                  style={{
                    textAlign: "center",
                    padding: 40,
                    color: "var(--text-muted)",
                  }}
                >
                  No attendance records for this session
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
