"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { get, ref, update } from "firebase/database";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  GraduationCap,
  History,
  KeyRound,
  Play,
  Radio,
  ShieldCheck,
  Square,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { db } from "@/lib/firebase";
import { friendlyError } from "@/lib/errors";
import {
  calcTotalPlanned,
  courseStats,
  formatDate,
  formatTimeOnly,
  hasLiveSession,
  pctColor,
  sessionStats,
  sortedSessions,
} from "@/lib/attendance";
import { finalizeClassSession, startClassSession } from "@/lib/session";
import {
  exportAllCoursesReport,
  exportCourseReport,
  exportEligibilityReport,
  exportSessionReport,
  downloadCSV,
} from "@/lib/csv";
import { LECTURER_NAV } from "@/lib/nav";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import {
  Avatar,
  ConfirmDialog,
  EligibilityBadge,
  EmptyState,
  ErrorBanner,
  ErrorScreen,
  Field,
  FieldGrid,
  LoadingScreen,
  Modal,
  PctBar,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  Toast,
  useToast,
} from "@/components/ui";

const PATHS = {
  users: "/Users",
  courses: "/Courses",
  rooms: "/Rooms",
  enrollments: "/Enrollments",
  sessions: "/ClassSessions",
  attendance: "/Attendance",
};

const PANEL_IDS = [...LECTURER_NAV.map((n) => n.id), "profile"];

const PANEL_META = {
  overview: { title: "Lecturer Dashboard", sub: "Your teaching at a glance" },
  courses: { title: "My Courses", sub: "Courses assigned to you" },
  attendance: {
    title: "Take Attendance",
    sub: "Connect the RFID reader and scan student cards",
  },
  reports: { title: "Attendance Reports", sub: "Detailed reports per course" },
  history: {
    title: "Attendance History",
    sub: "Browse past sessions and export records",
  },
  profile: { title: "My Profile", sub: "Your account" },
};

const CHART_TOOLTIP = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--text)",
};

export default function LecturerDashboardRoute() {
  return (
    <Suspense
      fallback={<LoadingScreen message="Loading dashboard..." color="var(--cyan)" />}
    >
      <LecturerDashboard />
    </Suspense>
  );
}

function LecturerDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const guard = useRoleGuard("lecturer");
  const { data, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState("");
  const [extendTarget, setExtendTarget] = useState(null);
  const [newEndDate, setNewEndDate] = useState("");
  const [historyFilter, setHistoryFilter] = useState({
    courseId: "all",
    dateFrom: "",
    dateTo: "",
  });

  // ── RFID / Web Serial state ──
  const [serialConnected, setSerialConnected] = useState(false);
  const [scanningActive, setScanningActive] = useState(false);
  const [scannedStudents, setScannedStudents] = useState([]);
  const [lastScan, setLastScan] = useState(null);
  const portRef = useRef(null);
  const readerRef = useRef(null);
  const scanHandlerRef = useRef(null);
  const activeCourseRef = useRef(null);
  const activeSessionRef = useRef(null);

  const requested = searchParams.get("panel");
  const activePanel = PANEL_IDS.includes(requested) ? requested : "overview";
  const goPanel = (id) => router.push(`/dashboard/lecturer?panel=${id}`);

  const allUsers = useMemo(() => data.users || {}, [data.users]);
  const allCourses = useMemo(() => data.courses || {}, [data.courses]);
  const rooms = useMemo(() => data.rooms || {}, [data.rooms]);
  const enrollments = useMemo(() => data.enrollments || {}, [data.enrollments]);
  const sessions = useMemo(() => data.sessions || {}, [data.sessions]);
  const attendance = useMemo(() => data.attendance || {}, [data.attendance]);

  const courses = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(allCourses).filter(
          ([, c]) => c.assignedLecturer === guard.user?.uid,
        ),
      ),
    [allCourses, guard.user?.uid],
  );

  const courseList = Object.entries(courses);
  const activeCourses = courseList.filter(([, c]) => c.status === "active");
  const pendingCourses = courseList.filter(([, c]) => c.status === "pending");
  const totalEnrolled = courseList.reduce(
    (a, [id]) => a + Object.keys(enrollments[id] || {}).length,
    0,
  );

  /* ── RFID card handler ─────────────────────────────────── */

  const handleCardScan = async (uid) => {
    const courseId = activeCourseRef.current;
    const sessionId = activeSessionRef.current;
    if (!scanningActive || !courseId || !sessionId) return;

    const roster = enrollments[courseId] || {};

    // Enrollments are keyed by school student ID; the card UID lives on /Users.
    const userByStudentId = {};
    Object.values(allUsers).forEach((u) => {
      if (u.studentId) userByStudentId[u.studentId] = u;
    });

    const match = Object.keys(roster).find(
      (studentId) => userByStudentId[studentId]?.rfidUid?.toUpperCase() === uid,
    );

    if (!match) {
      const knownHolder = Object.values(allUsers).find(
        (u) => u.rfidUid?.toUpperCase() === uid,
      );
      setLastScan({
        uid,
        status: "not_enrolled",
        name: knownHolder?.name || "Unknown card",
      });
      showToast(
        knownHolder
          ? `${knownHolder.name} is not enrolled in this course.`
          : `Card ${uid} is not registered to any student.`,
        "error",
      );
      return;
    }

    const studentName =
      userByStudentId[match]?.name || roster[match]?.studentName || match;

    try {
      const existing = await get(
        ref(db, `/Attendance/${courseId}/${sessionId}/${match}/status`),
      );
      if (existing.val() === "present") {
        setLastScan({ uid, status: "already", name: studentName });
        showToast(`${studentName} is already marked present.`, "warning");
        return;
      }

      const scanTime = new Date().toISOString();
      await update(ref(db), {
        [`/Attendance/${courseId}/${sessionId}/${match}`]: {
          status: "present",
          scanTime,
          studentId: match,
        },
        [`/Enrollments/${courseId}/${match}/lastScan`]: scanTime,
      });

      setLastScan({ uid, status: "success", name: studentName });
      setScannedStudents((prev) => [
        { uid, name: studentName, studentId: match, time: scanTime },
        ...prev.filter((s) => s.studentId !== match),
      ]);
      showToast(`${studentName} marked present.`);
    } catch (err) {
      setLastScan({ uid, status: "error", name: studentName });
      showToast(
        friendlyError(err, "Could not save this scan. Try tapping again."),
        "error",
      );
    }
  };

  // Keep the ref pointing at the newest closure — the serial read loop is
  // long-lived and would otherwise capture stale enrollments/users.
  useEffect(() => {
    scanHandlerRef.current = handleCardScan;
  });

  // Release the serial port if the lecturer navigates away mid-session.
  useEffect(() => {
    return () => {
      const reader = readerRef.current;
      const port = portRef.current;
      readerRef.current = null;
      portRef.current = null;
      if (reader) reader.cancel().catch(() => {});
      if (port) port.close().catch(() => {});
    };
  }, []);

  const readSerial = async (port) => {
    try {
      const decoder = new TextDecoderStream();
      port.readable.pipeTo(decoder.writable).catch(() => {});
      const reader = decoder.readable.getReader();
      readerRef.current = reader;

      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop();
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith("UID:")) {
            scanHandlerRef.current?.(
              trimmed.replace("UID:", "").trim().toUpperCase(),
            );
          }
        }
      }
    } catch {
      // The stream ends when the device is unplugged or the port is closed.
      setSerialConnected(false);
      setScanningActive(false);
    }
  };

  const connectSerial = async () => {
    if (typeof navigator === "undefined" || !("serial" in navigator)) {
      showToast(
        "This browser does not support the Web Serial API. Use Google Chrome or Microsoft Edge on a desktop.",
        "error",
      );
      return;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      portRef.current = port;
      setSerialConnected(true);
      showToast("RFID reader connected.");
      readSerial(port);
    } catch (err) {
      if (err?.name === "NotFoundError") return; // the picker was dismissed
      showToast(
        err?.name === "InvalidStateError" || /already open/i.test(err?.message || "")
          ? "That port is already in use. Close the Arduino Serial Monitor and try again."
          : friendlyError(err, "Could not connect to the RFID reader."),
        "error",
      );
    }
  };

  const disconnectSerial = async () => {
    const reader = readerRef.current;
    const port = portRef.current;
    readerRef.current = null;
    portRef.current = null;
    setScanningActive(false);
    setSerialConnected(false);
    try {
      if (reader) await reader.cancel();
      if (port) await port.close();
      showToast("RFID reader disconnected.");
    } catch {
      showToast("The reader was disconnected.", "info");
    }
  };

  /* ── Session control ───────────────────────────────────── */

  const startSession = async (courseId) => {
    setBusy(true);
    try {
      await startClassSession(courseId, courses[courseId], enrollments);
      showToast("Class session started — students can now scan their cards.");
    } catch (err) {
      showToast(friendlyError(err, "Could not start the session."), "error");
    } finally {
      setBusy(false);
    }
  };

  const endSession = (courseId) => {
    setConfirm({
      title: "End today's session",
      danger: true,
      confirmLabel: "End session",
      message:
        "Attendance will be finalised: every student's percentage and exam eligibility is recalculated. Students who have not scanned are recorded absent.",
      onConfirm: async () => {
        setBusy(true);
        try {
          const result = await finalizeClassSession(
            courseId,
            courses[courseId],
            enrollments,
          );
          setScanningActive(false);
          setScannedStudents([]);
          activeSessionRef.current = null;
          showToast(
            `Session finalised — ${result.presentCount} of ${result.total} students present.`,
          );
        } catch (err) {
          showToast(
            friendlyError(err, "Could not finalise the session."),
            "error",
          );
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const startCourse = (courseId, course) => {
    setConfirm({
      title: "Start course",
      danger: false,
      confirmLabel: "Start course",
      message: `Students will be able to enroll in "${course.courseName}" and attendance sessions can be held.`,
      onConfirm: async () => {
        try {
          await update(ref(db, `/Courses/${courseId}`), { status: "active" });
          showToast("Course started.");
        } catch (err) {
          showToast(friendlyError(err, "Could not start the course."), "error");
        }
      },
    });
  };

  const endCourse = (courseId, course) => {
    setConfirm({
      title: "End course",
      danger: true,
      confirmLabel: "End course",
      message: `This permanently ends "${course.courseName}". No further attendance can be taken. This cannot be undone.`,
      onConfirm: async () => {
        try {
          await update(ref(db, `/Courses/${courseId}`), {
            status: "ended",
            classToday: false,
            classTodayDate: "",
            activeSessionId: "",
          });
          showToast("Course ended.");
        } catch (err) {
          showToast(friendlyError(err, "Could not end the course."), "error");
        }
      },
    });
  };

  const saveExtension = async () => {
    try {
      const course = courses[extendTarget];
      if (!newEndDate) throw new Error("Please choose a new end date.");
      await update(ref(db, `/Courses/${extendTarget}`), {
        endDate: newEndDate,
        totalPlannedClasses: calcTotalPlanned(
          course.startDate,
          newEndDate,
          course.days || [],
        ),
      });
      showToast("Course end date updated.");
      setExtendTarget(null);
    } catch (err) {
      showToast(friendlyError(err, "Could not extend the course."), "error");
    }
  };

  const beginScanning = () => {
    const course = courses[selectedCourse];
    if (!course) {
      showToast("Select a course first.", "error");
      return;
    }
    if (!hasLiveSession(course) || !course.activeSessionId) {
      showToast("Start today's class session before scanning.", "error");
      return;
    }
    if (!serialConnected) {
      showToast("Connect the RFID reader first.", "error");
      return;
    }
    activeCourseRef.current = selectedCourse;
    activeSessionRef.current = course.activeSessionId;
    setScannedStudents([]);
    setLastScan(null);
    setScanningActive(true);
    showToast("Scanning started — ask students to tap their cards.");
  };

  const stopScanning = () => {
    setScanningActive(false);
    showToast("Scanning stopped. The session is still open.", "info");
  };

  const copyKey = async (key) => {
    try {
      await navigator.clipboard.writeText(key);
      showToast("Enrollment key copied to clipboard.");
    } catch {
      showToast(`Copy failed — the key is ${key}`, "warning");
    }
  };

  /* ── Guard states ──────────────────────────────────────── */

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading dashboard..." color="var(--cyan)" />;
  }
  if (guard.status === "error") {
    return (
      <ErrorScreen
        title="Could not verify your session"
        message={guard.error}
        onAction={guard.retry}
      />
    );
  }

  /* ── Derived ───────────────────────────────────────────── */

  const chartData = courseList.map(([id, c]) => {
    const s = courseStats(id, enrollments);
    return {
      name: (c.courseCode || c.courseName).slice(0, 12),
      Enrolled: s.enrolled,
      Eligible: s.eligible,
      Ineligible: s.ineligible,
    };
  });

  const totalEligible = chartData.reduce((a, c) => a + c.Eligible, 0);
  const totalIneligible = chartData.reduce((a, c) => a + c.Ineligible, 0);
  const eligibilityPie = [
    { name: "Eligible", value: totalEligible, color: "#38b000" },
    { name: "Ineligible", value: totalIneligible, color: "#e63946" },
  ].filter((d) => d.value > 0);

  const scanCourse = courses[selectedCourse];
  const scanSessionId = scanCourse?.activeSessionId;
  const scanRoster = Object.entries(enrollments[selectedCourse] || {});
  const scanRecords = attendance[selectedCourse]?.[scanSessionId] || {};
  const presentIds = scanRoster
    .filter(([sid]) => scanRecords[sid]?.status === "present")
    .map(([sid]) => sid);
  const missingStudents = scanRoster.filter(
    ([sid]) => scanRecords[sid]?.status !== "present",
  );

  const historySessions = (() => {
    const all = [];
    courseList.forEach(([courseId, c]) => {
      if (
        historyFilter.courseId !== "all" &&
        historyFilter.courseId !== courseId
      )
        return;
      sortedSessions(courseId, sessions).forEach(([sessionId, s]) => {
        const date = s.date || "";
        if (historyFilter.dateFrom && date < historyFilter.dateFrom) return;
        if (historyFilter.dateTo && date > historyFilter.dateTo) return;
        all.push({ courseId, sessionId, date, course: c });
      });
    });
    return all.sort((a, b) => b.date.localeCompare(a.date));
  })();

  const exportHistory = () => {
    const rows = [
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
    historySessions.forEach(({ courseId, sessionId, date, course }) => {
      const records = attendance[courseId]?.[sessionId] || {};
      Object.entries(enrollments[courseId] || {}).forEach(([sid, e]) => {
        rows.push([
          date,
          course.courseCode || "—",
          course.courseName,
          sid,
          e.studentName || sid,
          records[sid]?.status === "present" ? "Present" : "Absent",
          records[sid]?.scanTime
            ? new Date(records[sid].scanTime).toLocaleString()
            : "—",
        ]);
      });
    });
    downloadCSV(
      rows,
      `Attendance_History_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    showToast(`Exported ${historySessions.length} session(s).`);
  };

  const topbarActions = (
    <>
      {activePanel === "attendance" &&
        (serialConnected ? (
          <button className="btn btn-ghost" onClick={disconnectSerial}>
            <WifiOff size={15} /> Disconnect Reader
          </button>
        ) : (
          <button className="btn btn-cyan" onClick={connectSerial}>
            <Wifi size={15} /> Connect RFID Reader
          </button>
        ))}
      {activePanel === "reports" && courseList.length > 0 && (
        <button
          className="btn btn-ghost"
          onClick={() => {
            exportAllCoursesReport(courses, enrollments, "My_Courses_Report.csv");
            showToast("Course summary exported.");
          }}
        >
          <Download size={14} /> Export Summary
        </button>
      )}
    </>
  );

  const { title, sub } = PANEL_META[activePanel] || PANEL_META.overview;

  return (
    <DashboardShell
      role="lecturer"
      user={guard.user}
      activeId={activePanel}
      title={title}
      subtitle={
        activePanel === "overview" ? `Welcome back, ${guard.user.name}` : sub
      }
      actions={topbarActions}
      sidebarExtras={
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
      }
    >
      <ErrorBanner message={error} onDismiss={clearError} />

      {/* ═══ Overview ═══ */}
      {activePanel === "overview" && (
        <div className="fade-in">
          <StatGrid columns={4}>
            <StatCard
              label="My Courses"
              value={courseList.length}
              Icon={BookOpen}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Active"
              value={activeCourses.length}
              Icon={Activity}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label="Pending"
              value={pendingCourses.length}
              Icon={Clock}
              color="var(--yellow-dark)"
              bg="var(--yellow-bg)"
            />
            <StatCard
              label="Total Enrolled"
              value={totalEnrolled}
              Icon={GraduationCap}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
          </StatGrid>

          {/* Today's classes */}
          {(() => {
            const todayName = new Date().toLocaleDateString("en-US", {
              weekday: "long",
            });
            const todays = activeCourses.filter(([, c]) =>
              (c.days || []).includes(todayName),
            );
            if (todays.length === 0) return null;
            return (
              <SectionCard
                title={`Today — ${todayName}`}
                subtitle={`${todays.length} class${todays.length !== 1 ? "es" : ""} scheduled`}
              >
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  {todays.map(([id, c]) => {
                    const live = hasLiveSession(c);
                    return (
                      <div
                        key={id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          flexWrap: "wrap",
                          padding: "12px 16px",
                          borderRadius: 10,
                          background: live
                            ? "var(--green-bg)"
                            : "var(--surface-alt)",
                          border: `1px solid ${live ? "var(--green)" : "var(--border)"}`,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                          }}
                        >
                          {live && (
                            <div
                              style={{
                                width: 9,
                                height: 9,
                                borderRadius: "50%",
                                background: "var(--green)",
                                animation: "pulse 1s infinite",
                              }}
                            />
                          )}
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 14 }}>
                              {c.courseName}
                            </div>
                            <div
                              style={{
                                fontSize: 12,
                                color: "var(--text-muted)",
                              }}
                            >
                              {c.startTime} – {c.endTime} ·{" "}
                              {Object.keys(enrollments[id] || {}).length} enrolled
                            </div>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          {live ? (
                            <>
                              <button
                                className="btn btn-cyan btn-sm"
                                onClick={() => {
                                  setSelectedCourse(id);
                                  goPanel("attendance");
                                }}
                              >
                                <Radio size={13} /> Scan
                              </button>
                              <button
                                className="btn btn-danger btn-sm"
                                onClick={() => endSession(id)}
                                disabled={busy}
                              >
                                <Square size={13} /> End
                              </button>
                            </>
                          ) : (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => startSession(id)}
                              disabled={busy}
                            >
                              <Play size={13} /> Start Session
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SectionCard>
            );
          })()}

          {courseList.length > 0 && (
            <div className="chart-grid">
              <div className="card" style={{ padding: 20 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 15,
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
                  Students enrolled, eligible and at risk in each course
                </p>
                <ResponsiveContainer width="100%" height={210}>
                  <BarChart
                    data={chartData}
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
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={CHART_TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Enrolled" fill="#48cae4" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Eligible" fill="#38b000" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="Ineligible"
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
                {eligibilityPie.length > 0 ? (
                  <ResponsiveContainer width="100%" height={210}>
                    <PieChart>
                      <Pie
                        data={eligibilityPie}
                        cx="50%"
                        cy="50%"
                        innerRadius={54}
                        outerRadius={82}
                        dataKey="value"
                        paddingAngle={4}
                        strokeWidth={0}
                      >
                        {eligibilityPie.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={CHART_TOOLTIP} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div
                    style={{
                      height: 210,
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
          )}

          <SectionCard
            title="My Courses"
            subtitle="Select a course to open its full report"
            padded={false}
            actions={
              <button
                className="btn btn-primary btn-sm"
                onClick={() => goPanel("courses")}
              >
                View All
              </button>
            }
          >
            {courseList.length === 0 ? (
              <EmptyState
                Icon={BookOpen}
                title="No courses assigned"
                message="Your Head of Department assigns courses to you. Contact them if you expect one here."
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Status</th>
                      <th>Session Today</th>
                      <th>Enrolled</th>
                      <th>Sessions Held</th>
                      <th>Period</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courseList.slice(0, 6).map(([id, c]) => (
                      <tr
                        key={id}
                        className="row-link"
                        onClick={() =>
                          router.push(`/dashboard/lecturer/courses/${id}`)
                        }
                      >
                        <td>
                          <div style={{ fontWeight: 600 }}>{c.courseName}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {c.courseCode || "—"}
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={c.status} />
                        </td>
                        <td>
                          <span
                            className={`badge ${hasLiveSession(c) ? "badge-green" : "badge-gray"}`}
                          >
                            {hasLiveSession(c) ? "Open" : "—"}
                          </span>
                        </td>
                        <td>{Object.keys(enrollments[id] || {}).length}</td>
                        <td>{sortedSessions(id, sessions).length}</td>
                        <td style={{ fontSize: 13 }}>
                          {formatDate(c.startDate)} → {formatDate(c.endDate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* ═══ My Courses ═══ */}
      {activePanel === "courses" && (
        <div className="fade-in">
          {courseList.length === 0 ? (
            <div className="card">
              <EmptyState
                Icon={BookOpen}
                title="No courses assigned yet"
                message="Your Head of Department assigns courses to you. Contact them if you expect one here."
              />
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(330px, 1fr))",
                gap: 16,
              }}
            >
              {courseList.map(([id, c]) => {
                const s = courseStats(id, enrollments);
                const live = hasLiveSession(c);
                return (
                  <div key={id} className="card card-hover" style={{ padding: 20 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 10,
                        marginBottom: 14,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontFamily: "var(--font-display)",
                            fontWeight: 700,
                            fontSize: 15,
                          }}
                        >
                          {c.courseName}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                          {c.courseCode || "No course code"}
                        </div>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>

                    <div
                      className="field-grid field-grid-2"
                      style={{ marginBottom: 14 }}
                    >
                      {[
                        { label: "Enrolled", value: s.enrolled },
                        {
                          label: "Sessions",
                          value: sortedSessions(id, sessions).length,
                        },
                        {
                          label: "Days",
                          value:
                            (c.days || []).map((d) => d.slice(0, 3)).join(", ") ||
                            "—",
                        },
                        {
                          label: "Time",
                          value: `${c.startTime || "—"} – ${c.endTime || "—"}`,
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
                            style={{ fontSize: 13, fontWeight: 500, marginTop: 2 }}
                          >
                            {d.value}
                          </div>
                        </div>
                      ))}
                    </div>

                    {c.enrollmentKey && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "8px 12px",
                          borderRadius: 8,
                          background: "var(--yellow-bg)",
                          border: "1px solid var(--yellow-light)",
                          marginBottom: 14,
                          gap: 10,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 10,
                              color: "#7a7400",
                              fontWeight: 700,
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                            }}
                          >
                            Enrollment Key
                          </div>
                          <div
                            style={{
                              fontSize: 15,
                              fontWeight: 700,
                              color: "#4a4400",
                              fontFamily: "monospace",
                              letterSpacing: 2,
                            }}
                          >
                            {c.enrollmentKey}
                          </div>
                        </div>
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ flexShrink: 0 }}
                          onClick={() => copyKey(c.enrollmentKey)}
                        >
                          <Copy size={13} />
                        </button>
                      </div>
                    )}

                    {c.status === "active" && (
                      <div
                        style={{
                          padding: "10px 12px",
                          borderRadius: 8,
                          background: live ? "var(--green-bg)" : "var(--surface-alt)",
                          border: `1px solid ${live ? "var(--green)" : "var(--border)"}`,
                          marginBottom: 14,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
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
                            Session Today
                          </div>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 600,
                              color: live
                                ? "var(--green-dark)"
                                : "var(--text-muted)",
                            }}
                          >
                            {live ? "Open — scanning allowed" : "Not started"}
                          </div>
                        </div>
                        <button
                          className={`btn btn-sm ${live ? "btn-danger" : "btn-primary"}`}
                          disabled={busy}
                          onClick={() =>
                            live ? endSession(id) : startSession(id)
                          }
                        >
                          {live ? "End" : "Start"}
                        </button>
                      </div>
                    )}

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          router.push(`/dashboard/lecturer/courses/${id}`)
                        }
                      >
                        <Eye size={13} /> View
                      </button>
                      {c.status === "pending" && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => startCourse(id, c)}
                        >
                          <Play size={13} /> Start Course
                        </button>
                      )}
                      {c.status === "active" && (
                        <>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setSelectedCourse(id);
                              goPanel("attendance");
                            }}
                          >
                            <Radio size={13} /> Attendance
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setExtendTarget(id);
                              setNewEndDate(c.endDate || "");
                            }}
                          >
                            <CalendarDays size={13} /> Extend
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => endCourse(id, c)}
                          >
                            <Square size={13} /> End
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══ Take Attendance ═══ */}
      {activePanel === "attendance" && (
        <div className="fade-in">
          <div className="chart-grid" style={{ marginBottom: 0 }}>
            {/* Left column — the four steps */}
            <div>
              <SectionCard
                title="Step 1 — Select the course"
                subtitle="Choose the class you are teaching right now"
              >
                <select
                  className="form-select"
                  value={selectedCourse}
                  onChange={(e) => setSelectedCourse(e.target.value)}
                  disabled={scanningActive}
                >
                  <option value="">Select a course...</option>
                  {activeCourses.map(([id, c]) => (
                    <option key={id} value={id}>
                      {c.courseName}
                      {c.courseCode ? ` (${c.courseCode})` : ""}
                    </option>
                  ))}
                </select>
                {activeCourses.length === 0 && (
                  <div className="alert alert-warning" style={{ marginTop: 12 }}>
                    <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                    No active courses. Open <strong>My Courses</strong> and start a
                    course first.
                  </div>
                )}
              </SectionCard>

              {scanCourse && (
                <SectionCard
                  title="Step 2 — Open today's session"
                  subtitle="A session must be open before any card can be scanned"
                >
                  {(() => {
                    const live = hasLiveSession(scanCourse);
                    return (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          flexWrap: "wrap",
                          padding: "12px 16px",
                          borderRadius: 9,
                          background: live
                            ? "var(--green-bg)"
                            : "var(--surface-alt)",
                          border: `1px solid ${live ? "var(--green)" : "var(--border)"}`,
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontSize: 13.5,
                              fontWeight: 600,
                              color: live ? "var(--green-dark)" : "var(--text)",
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            {live && (
                              <CheckCircle2 size={15} color="var(--green-dark)" />
                            )}
                            {live ? "Session open" : "No session started"}
                          </div>
                          <div
                            style={{
                              fontSize: 11.5,
                              color: "var(--text-muted)",
                              marginTop: 2,
                            }}
                          >
                            {formatDate(new Date().toISOString().slice(0, 10))} ·{" "}
                            {scanRoster.length} enrolled
                          </div>
                        </div>
                        <button
                          className={`btn btn-sm ${live ? "btn-danger" : "btn-primary"}`}
                          disabled={busy}
                          onClick={() =>
                            live
                              ? endSession(selectedCourse)
                              : startSession(selectedCourse)
                          }
                        >
                          {live ? "End Session" : "Start Session"}
                        </button>
                      </div>
                    );
                  })()}
                </SectionCard>
              )}

              <SectionCard
                title="Step 3 — Connect the RFID reader"
                subtitle="Plug the RC522 into USB. Chrome or Edge on desktop only."
              >
                <div
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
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
                      flex: 1,
                      color: serialConnected
                        ? "var(--green-dark)"
                        : "var(--text-muted)",
                    }}
                  >
                    {serialConnected
                      ? "Reader connected at 115200 baud"
                      : "Reader not connected"}
                  </span>
                  {serialConnected ? (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={disconnectSerial}
                    >
                      Disconnect
                    </button>
                  ) : (
                    <button className="btn btn-cyan btn-sm" onClick={connectSerial}>
                      Connect
                    </button>
                  )}
                </div>
                <div className="alert alert-info" style={{ marginTop: 14 }}>
                  <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                  Close the Arduino Serial Monitor first — it holds an exclusive
                  lock on the port.
                </div>
              </SectionCard>

              <SectionCard
                title="Step 4 — Scan student cards"
                subtitle="Students tap their cards one at a time"
              >
                {scanningActive ? (
                  <button
                    className="btn btn-danger btn-full"
                    onClick={stopScanning}
                  >
                    <Square size={14} /> Stop Scanning
                  </button>
                ) : (
                  <button
                    className="btn btn-primary btn-full"
                    onClick={beginScanning}
                    disabled={
                      !serialConnected ||
                      !scanCourse ||
                      !hasLiveSession(scanCourse)
                    }
                  >
                    <Play size={14} /> Start Attendance Scanning
                  </button>
                )}
                {!scanningActive && (
                  <ul
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted)",
                      marginTop: 12,
                      paddingLeft: 18,
                      lineHeight: 1.8,
                    }}
                  >
                    {!scanCourse && <li>Select a course in step 1.</li>}
                    {scanCourse && !hasLiveSession(scanCourse) && (
                      <li>Open today&apos;s session in step 2.</li>
                    )}
                    {!serialConnected && <li>Connect the reader in step 3.</li>}
                  </ul>
                )}
              </SectionCard>
            </div>

            {/* Right column — live results */}
            <div>
              <SectionCard title="Last Scan">
                {lastScan ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      padding: 16,
                      borderRadius: 10,
                      background:
                        lastScan.status === "success"
                          ? "var(--green-bg)"
                          : lastScan.status === "already"
                            ? "var(--yellow-bg)"
                            : "var(--danger-bg)",
                      border: `1px solid ${
                        lastScan.status === "success"
                          ? "var(--green)"
                          : lastScan.status === "already"
                            ? "var(--yellow-light)"
                            : "#fecaca"
                      }`,
                    }}
                  >
                    {lastScan.status === "success" ? (
                      <CheckCircle2 size={30} color="var(--green-dark)" />
                    ) : lastScan.status === "already" ? (
                      <AlertTriangle size={30} color="#7a7400" />
                    ) : (
                      <XCircle size={30} color="var(--danger)" />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 15,
                          color:
                            lastScan.status === "success"
                              ? "var(--green-dark)"
                              : lastScan.status === "already"
                                ? "#7a7400"
                                : "var(--danger)",
                        }}
                      >
                        {lastScan.status === "success"
                          ? "Marked present"
                          : lastScan.status === "already"
                            ? "Already scanned"
                            : lastScan.status === "error"
                              ? "Save failed — tap again"
                              : "Not enrolled"}
                      </div>
                      <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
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
                      padding: 24,
                      color: "var(--text-muted)",
                      fontSize: 13,
                    }}
                  >
                    {scanningActive
                      ? "Waiting for a card..."
                      : "Start scanning to begin"}
                  </div>
                )}
              </SectionCard>

              <SectionCard
                title={`Present (${presentIds.length} of ${scanRoster.length})`}
                subtitle="Updates live as cards are tapped"
                actions={
                  scanningActive ? (
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 6 }}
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
                  ) : null
                }
              >
                <PctBar
                  pct={
                    scanRoster.length
                      ? Math.round((presentIds.length / scanRoster.length) * 100)
                      : 0
                  }
                />
                <div
                  style={{ maxHeight: 260, overflowY: "auto", marginTop: 14 }}
                >
                  {scannedStudents.length === 0 ? (
                    <div
                      style={{
                        textAlign: "center",
                        padding: 24,
                        color: "var(--text-muted)",
                        fontSize: 13,
                      }}
                    >
                      No cards scanned in this sitting yet
                    </div>
                  ) : (
                    scannedStudents.map((s) => (
                      <div
                        key={s.studentId}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          padding: "9px 12px",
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
                            minWidth: 0,
                          }}
                        >
                          <Avatar
                            name={s.name}
                            size={30}
                            from="var(--green)"
                            to="var(--green-dark)"
                          />
                          <div style={{ minWidth: 0 }}>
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
                              {s.studentId}
                            </div>
                          </div>
                        </div>
                        <div
                          style={{ fontSize: 11, color: "var(--text-muted)" }}
                        >
                          {formatTimeOnly(s.time)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </SectionCard>

              {selectedCourse && hasLiveSession(scanCourse) && (
                <SectionCard
                  title={`Not yet scanned (${missingStudents.length})`}
                  subtitle="These students will be recorded absent when the session ends"
                >
                  {missingStudents.length === 0 ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        color: "var(--green-dark)",
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      <CheckCircle2 size={16} /> Everyone has been marked present.
                    </div>
                  ) : (
                    <div style={{ maxHeight: 220, overflowY: "auto" }}>
                      {missingStudents.map(([sid, e]) => (
                        <div
                          key={sid}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 10,
                            padding: "8px 12px",
                            borderRadius: 8,
                            marginBottom: 6,
                            background: "var(--surface-alt)",
                            border: "1px solid var(--border)",
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>
                              {e.studentName || sid}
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
                          </div>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              router.push(
                                `/dashboard/lecturer/courses/${selectedCourse}/sessions/${scanSessionId}`,
                              )
                            }
                          >
                            Mark manually
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ Reports ═══ */}
      {activePanel === "reports" && (
        <div className="fade-in">
          {courseList.length === 0 ? (
            <div className="card">
              <EmptyState
                Icon={FileText}
                title="No reports yet"
                message="Reports appear once you have courses with enrolled students."
              />
            </div>
          ) : (
            courseList.map(([courseId, c]) => {
              const s = courseStats(courseId, enrollments);
              const held = sortedSessions(courseId, sessions);
              const planned = calcTotalPlanned(
                c.startDate,
                c.endDate,
                c.days || [],
              );
              return (
                <SectionCard
                  key={courseId}
                  title={c.courseName}
                  subtitle={`${c.courseCode || "No code"} · ${
                    (c.days || []).join(", ") || "No days"
                  } · ${c.startTime}–${c.endTime}`}
                  padded={false}
                  actions={
                    <>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          router.push(`/dashboard/lecturer/courses/${courseId}`)
                        }
                      >
                        <Eye size={13} /> Open
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          exportCourseReport(
                            c,
                            courseId,
                            enrollments,
                            sessions,
                            attendance,
                          )
                        }
                      >
                        <Download size={13} /> Attendance CSV
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          exportEligibilityReport(c, courseId, enrollments)
                        }
                      >
                        <ShieldCheck size={13} /> Eligibility CSV
                      </button>
                    </>
                  }
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    {[
                      { label: "Enrolled", value: s.enrolled, color: "var(--cyan)" },
                      {
                        label: "Sessions",
                        value: `${held.length}/${planned}`,
                        color: "var(--text)",
                      },
                      {
                        label: "Avg %",
                        value: s.enrolled ? `${s.avgPct}%` : "—",
                        color: pctColor(s.avgPct),
                      },
                      {
                        label: "Eligible",
                        value: s.eligible,
                        color: "var(--green)",
                      },
                      {
                        label: "At Risk",
                        value: s.ineligible,
                        color: "var(--danger)",
                      },
                    ].map((x) => (
                      <div
                        key={x.label}
                        style={{ padding: "16px 12px", textAlign: "center" }}
                      >
                        <div
                          style={{
                            fontFamily: "var(--font-display)",
                            fontSize: 24,
                            fontWeight: 800,
                            color: x.color,
                          }}
                        >
                          {x.value}
                        </div>
                        <div
                          style={{
                            fontSize: 10.5,
                            color: "var(--text-muted)",
                            textTransform: "uppercase",
                            letterSpacing: "0.5px",
                          }}
                        >
                          {x.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  {s.enrolled === 0 ? (
                    <EmptyState
                      Icon={GraduationCap}
                      title="No students enrolled"
                      message={`Share the enrollment key ${c.enrollmentKey || ""} with your class.`}
                    />
                  ) : (
                    <div className="table-responsive">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th style={{ minWidth: 170 }}>Attendance</th>
                            <th>Attended</th>
                            <th>Eligibility</th>
                          </tr>
                        </thead>
                        <tbody>
                          {s.entries.map(([sid, e]) => (
                            <tr key={sid}>
                              <td>
                                <div style={{ fontWeight: 600 }}>
                                  {e.studentName || sid}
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
                              </td>
                              <td>
                                <PctBar pct={e.attendancePercentage ?? 0} />
                              </td>
                              <td style={{ fontSize: 13 }}>
                                {e.attendedClasses || 0} / {planned}
                              </td>
                              <td>
                                <EligibilityBadge
                                  eligible={e.eligibleForExam !== false}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </SectionCard>
              );
            })
          )}
        </div>
      )}

      {/* ═══ History ═══ */}
      {activePanel === "history" && (
        <div className="fade-in">
          <div className="card" style={{ padding: "16px 20px", marginBottom: 20 }}>
            <div
              style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                alignItems: "flex-end",
              }}
            >
              <div style={{ flex: "1 1 190px" }}>
                <label className="form-label">Course</label>
                <select
                  className="form-select"
                  style={{ padding: "8px 12px", fontSize: 13 }}
                  value={historyFilter.courseId}
                  onChange={(e) =>
                    setHistoryFilter((f) => ({ ...f, courseId: e.target.value }))
                  }
                >
                  <option value="all">All courses</option>
                  {courseList.map(([id, c]) => (
                    <option key={id} value={id}>
                      {c.courseName}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ flex: "1 1 150px" }}>
                <label className="form-label">From</label>
                <input
                  className="form-input"
                  type="date"
                  style={{ padding: "8px 12px", fontSize: 13 }}
                  value={historyFilter.dateFrom}
                  onChange={(e) =>
                    setHistoryFilter((f) => ({ ...f, dateFrom: e.target.value }))
                  }
                />
              </div>
              <div style={{ flex: "1 1 150px" }}>
                <label className="form-label">To</label>
                <input
                  className="form-input"
                  type="date"
                  style={{ padding: "8px 12px", fontSize: 13 }}
                  value={historyFilter.dateTo}
                  onChange={(e) =>
                    setHistoryFilter((f) => ({ ...f, dateTo: e.target.value }))
                  }
                />
              </div>
              <button
                className="btn btn-ghost"
                onClick={() =>
                  setHistoryFilter({ courseId: "all", dateFrom: "", dateTo: "" })
                }
              >
                Clear
              </button>
              <button
                className="btn btn-primary"
                onClick={exportHistory}
                disabled={historySessions.length === 0}
              >
                <Download size={14} /> Export Filtered
              </button>
            </div>
          </div>

          {historySessions.length === 0 ? (
            <div className="card">
              <EmptyState
                Icon={History}
                title="No sessions found"
                message="No class sessions match the selected filters."
              />
            </div>
          ) : (
            <>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginBottom: 12,
                }}
              >
                {historySessions.length} session
                {historySessions.length !== 1 ? "s" : ""} found
              </div>
              {historySessions.map(({ courseId, sessionId, date, course }) => {
                const st = sessionStats(
                  courseId,
                  sessionId,
                  enrollments,
                  attendance,
                );
                return (
                  <div
                    key={`${courseId}-${sessionId}`}
                    className="card"
                    style={{
                      padding: "14px 18px",
                      marginBottom: 12,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 16,
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 14 }}
                    >
                      <div
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 12,
                          background: "var(--cyan-bg)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <History size={19} color="var(--cyan-dark)" />
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14.5 }}>
                          {formatDate(date)}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--text-muted)",
                            marginTop: 2,
                          }}
                        >
                          {course.courseName} · {course.courseCode || "—"}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 14,
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ textAlign: "center" }}>
                        <div
                          style={{
                            fontFamily: "var(--font-display)",
                            fontSize: 19,
                            fontWeight: 800,
                            color: pctColor(st.pct),
                          }}
                        >
                          {st.pct}%
                        </div>
                        <div
                          style={{ fontSize: 10, color: "var(--text-muted)" }}
                        >
                          Attendance
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <span className="badge badge-green">
                          {st.present} Present
                        </span>
                        <span className="badge badge-red">
                          {st.absent} Absent
                        </span>
                      </div>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          router.push(
                            `/dashboard/lecturer/courses/${courseId}/sessions/${sessionId}`,
                          )
                        }
                      >
                        <Eye size={13} /> View
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          exportSessionReport(
                            course,
                            courseId,
                            sessionId,
                            date,
                            enrollments,
                            attendance,
                          )
                        }
                      >
                        <Download size={13} /> Export
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* ═══ Profile ═══ */}
      {activePanel === "profile" && (
        <div className="fade-in" style={{ maxWidth: 640 }}>
          <div className="card" style={{ padding: 26 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 18,
                marginBottom: 24,
                paddingBottom: 22,
                borderBottom: "1px solid var(--border)",
                flexWrap: "wrap",
              }}
            >
              <Avatar name={guard.user.name} size={66} />
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 800,
                    fontSize: 20,
                  }}
                >
                  {guard.user.name}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {guard.user.email}
                </div>
                <span
                  className="badge badge-cyan"
                  style={{ marginTop: 8, fontSize: 11 }}
                >
                  Lecturer
                </span>
              </div>
            </div>

            <FieldGrid columns={2}>
              <Field label="Full Name" value={guard.user.name} />
              <Field label="Email Address" value={guard.user.email} />
              <Field label="Department" value={guard.user.department || "—"} />
              <Field label="Staff ID" value={guard.user.staffId || "—"} mono />
              <Field label="Courses Assigned" value={courseList.length} />
              <Field label="Active Courses" value={activeCourses.length} />
              <Field label="Students Taught" value={totalEnrolled} />
              <Field label="Phone" value={guard.user.phone || "—"} />
            </FieldGrid>

            <div
              className="alert alert-info"
              style={{ marginTop: 22, alignItems: "center" }}
            >
              <KeyRound size={16} style={{ flexShrink: 0 }} />
              Use <strong>Change Password</strong> in the account menu to receive
              a reset link at {guard.user.email}.
            </div>
          </div>
        </div>
      )}

      {/* ═══ Extend modal ═══ */}
      {extendTarget && (
        <Modal
          title="Extend Course End Date"
          subtitle={courses[extendTarget]?.courseName}
          onClose={() => setExtendTarget(null)}
          maxWidth={430}
        >
          <label className="form-label">New End Date *</label>
          <input
            className="form-input"
            type="date"
            min={courses[extendTarget]?.endDate}
            value={newEndDate}
            onChange={(e) => setNewEndDate(e.target.value)}
          />
          <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8 }}>
            Current end date: {formatDate(courses[extendTarget]?.endDate)}.
            Extending adds planned sessions, which lowers everyone&apos;s current
            percentage until the extra classes are held.
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 22 }}>
            <button
              className="btn btn-ghost"
              style={{ flex: 1 }}
              onClick={() => setExtendTarget(null)}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 2 }}
              onClick={saveExtension}
            >
              Save New Date
            </button>
          </div>
        </Modal>
      )}

      <ConfirmDialog dialog={confirm} onClose={() => setConfirm(null)} />
      <Toast toast={toast} />
    </DashboardShell>
  );
}
