"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ref, remove, update } from "firebase/database";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Eye,
  GraduationCap,
  KeyRound,
  Pencil,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { db } from "@/lib/firebase";
import { AppError, friendlyError } from "@/lib/errors";
import {
  ELIGIBILITY_THRESHOLD,
  calcTotalPlanned,
  courseStats,
  formatDate,
  pctColor,
  sortedSessions,
  todayISO,
} from "@/lib/attendance";
import { exportAllCoursesReport } from "@/lib/csv";
import { HOD_NAV } from "@/lib/nav";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import CourseFormModal from "@/components/CourseFormModal";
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
};

const PANEL_IDS = [...HOD_NAV.map((n) => n.id), "profile"];

const PANEL_META = {
  overview: { title: "HOD Dashboard", sub: "Department overview" },
  courses: { title: "Courses", sub: "Create and manage your department's courses" },
  lecturers: { title: "Lecturers", sub: "Lecturers in your department" },
  students: { title: "Students", sub: "Students in your department" },
  reports: {
    title: "Attendance Reports",
    sub: "Attendance statistics for every course",
  },
  alerts: {
    title: "Notifications",
    sub: "Issues that need your attention",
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

export default function HodDashboardRoute() {
  return (
    <Suspense
      fallback={<LoadingScreen message="Loading dashboard..." color="var(--green)" />}
    >
      <HodDashboard />
    </Suspense>
  );
}

function HodDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const guard = useRoleGuard("hod");
  const { data, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [confirm, setConfirm] = useState(null);
  const [courseModal, setCourseModal] = useState(null); // {mode, courseId, course}
  const [quickModal, setQuickModal] = useState(null); // {type, courseId, course}
  const [quickForm, setQuickForm] = useState({});
  const [quickError, setQuickError] = useState("");
  const [saving, setSaving] = useState(false);

  const requested = searchParams.get("panel");
  const activePanel = PANEL_IDS.includes(requested) ? requested : "overview";
  const goPanel = (id) => {
    setSearch("");
    router.push(`/dashboard/hod?panel=${id}`);
  };

  const dept = guard.user?.department;
  const allUsers = useMemo(() => data.users || {}, [data.users]);
  const allCourses = useMemo(() => data.courses || {}, [data.courses]);
  const enrollments = useMemo(() => data.enrollments || {}, [data.enrollments]);
  const sessions = useMemo(() => data.sessions || {}, [data.sessions]);
  const allRooms = useMemo(() => data.rooms || {}, [data.rooms]);

  const courses = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(allCourses).filter(([, c]) => c.department === dept),
      ),
    [allCourses, dept],
  );
  const lecturers = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(allUsers).filter(
          ([, u]) => u.role === "lecturer" && u.department === dept,
        ),
      ),
    [allUsers, dept],
  );
  const students = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(allUsers).filter(
          ([, u]) => u.role === "student" && u.department === dept,
        ),
      ),
    [allUsers, dept],
  );
  const rooms = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(allRooms).filter(
          ([, r]) => !r.department || r.department === dept,
        ),
      ),
    [allRooms, dept],
  );

  const courseList = Object.entries(courses);
  const lecturerList = Object.entries(lecturers);
  const studentList = Object.entries(students);

  const activeCourses = courseList.filter(([, c]) => c.status === "active");
  const pendingCourses = courseList.filter(([, c]) => c.status === "pending");
  const endedCourses = courseList.filter(([, c]) => c.status === "ended");
  const totalEnrolled = courseList.reduce(
    (a, [id]) => a + Object.keys(enrollments[id] || {}).length,
    0,
  );

  /* ── Notifications ─────────────────────────────────────── */
  const alerts = useMemo(() => {
    const list = [];
    const today = todayISO();

    Object.entries(courses).forEach(([id, c]) => {
      if (!c.assignedLecturer) {
        list.push({
          key: `nolect-${id}`,
          level: "error",
          Icon: UserCheck,
          title: `"${c.courseName}" has no lecturer`,
          detail: "Assign a lecturer before the course can start.",
          href: `/dashboard/hod/courses/${id}`,
        });
      }
      if (c.status === "pending" && c.startDate && c.startDate < today) {
        list.push({
          key: `late-${id}`,
          level: "warning",
          Icon: CalendarDays,
          title: `"${c.courseName}" has not been started`,
          detail: `Its start date was ${formatDate(c.startDate)} but the lecturer has not started it.`,
          href: `/dashboard/hod/courses/${id}`,
        });
      }
      if (c.status === "active" && c.endDate && c.endDate < today) {
        list.push({
          key: `over-${id}`,
          level: "warning",
          Icon: CalendarDays,
          title: `"${c.courseName}" is past its end date`,
          detail: `It ended ${formatDate(c.endDate)}. Extend it or ask the lecturer to close it.`,
          href: `/dashboard/hod/courses/${id}`,
        });
      }

      Object.entries(enrollments[id] || {}).forEach(([sid, e]) => {
        if (e.eligibleForExam === false) {
          list.push({
            key: `elig-${id}-${sid}`,
            level: "warning",
            Icon: ShieldCheck,
            title: `${e.studentName || sid} is below ${ELIGIBILITY_THRESHOLD}% in ${c.courseName}`,
            detail: `Currently ${Math.round(e.attendancePercentage ?? 0)}% — not eligible for CAT or final examinations.`,
            href: `/dashboard/hod/courses/${id}`,
          });
        }
      });
    });

    Object.entries(students).forEach(([uid, u]) => {
      if (!u.rfidUid) {
        list.push({
          key: `rfid-${uid}`,
          level: "info",
          Icon: CreditCard,
          title: `${u.name} has no RFID card`,
          detail:
            "The reader cannot mark this student present. Ask the system administrator to issue a card.",
          href: `/dashboard/hod/students/${uid}`,
        });
      }
    });

    const order = { error: 0, warning: 1, info: 2 };
    return list.sort((a, b) => order[a.level] - order[b.level]);
  }, [courses, enrollments, students]);

  /* ── Actions ───────────────────────────────────────────── */

  const deleteCourse = (id, c) => {
    setConfirm({
      title: "Delete course",
      danger: true,
      confirmLabel: "Delete course",
      message: `Delete "${c.courseName}"? Its enrollments, sessions and attendance records are removed too. This cannot be undone.`,
      onConfirm: async () => {
        try {
          await Promise.all([
            remove(ref(db, `/Courses/${id}`)),
            remove(ref(db, `/Enrollments/${id}`)),
            remove(ref(db, `/ClassSessions/${id}`)),
            remove(ref(db, `/Attendance/${id}`)),
          ]);
          showToast(`Course "${c.courseName}" deleted.`);
        } catch (err) {
          showToast(friendlyError(err, "Could not delete the course."), "error");
        }
      },
    });
  };

  const openQuick = (type, courseId, course) => {
    setQuickForm(
      type === "extend"
        ? { newEndDate: course.endDate || "" }
        : { newLecturer: course.assignedLecturer || "" },
    );
    setQuickError("");
    setQuickModal({ type, courseId, course });
  };

  const saveQuick = async () => {
    setQuickError("");
    setSaving(true);
    try {
      const { type, courseId, course } = quickModal;

      if (type === "extend") {
        if (!quickForm.newEndDate)
          throw new AppError("Please choose a new end date.");
        if (quickForm.newEndDate < course.startDate)
          throw new AppError("The end date cannot be before the start date.");
        await update(ref(db, `/Courses/${courseId}`), {
          endDate: quickForm.newEndDate,
          totalPlannedClasses: calcTotalPlanned(
            course.startDate,
            quickForm.newEndDate,
            course.days || [],
          ),
        });
        showToast("Course end date updated.");
      } else {
        if (!quickForm.newLecturer)
          throw new AppError("Please select a lecturer.");
        await update(ref(db, `/Courses/${courseId}`), {
          assignedLecturer: quickForm.newLecturer,
          assignedLecturerName: lecturers[quickForm.newLecturer]?.name || "",
        });
        showToast("Lecturer reassigned.");
      }
      setQuickModal(null);
    } catch (err) {
      setQuickError(friendlyError(err, "Could not save the change."));
    } finally {
      setSaving(false);
    }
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
    return <LoadingScreen message="Loading dashboard..." color="var(--green)" />;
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

  /* ── Derived chart data ────────────────────────────────── */

  const courseChartData = courseList.map(([id, c]) => {
    const s = courseStats(id, enrollments);
    return {
      name: (c.courseCode || c.courseName).slice(0, 12),
      Enrolled: s.enrolled,
      "Avg %": s.avgPct,
      eligible: s.eligible,
      ineligible: s.ineligible,
    };
  });

  const totalEligible = courseChartData.reduce((a, c) => a + c.eligible, 0);
  const totalIneligible = courseChartData.reduce((a, c) => a + c.ineligible, 0);
  const eligibilityPie = [
    { name: "Eligible", value: totalEligible, color: "#38b000" },
    { name: "Ineligible", value: totalIneligible, color: "#e63946" },
  ].filter((d) => d.value > 0);

  const matches = (u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [u.name, u.email, u.studentId, u.staffId, u.courseName, u.courseCode]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  };

  const filteredCourses = courseList.filter(
    ([, c]) =>
      (statusFilter === "all" || c.status === statusFilter) && matches(c),
  );

  const topbarActions = (
    <>
      {["courses", "lecturers", "students"].includes(activePanel) && (
        <input
          className="form-input"
          style={{ width: 210, padding: "8px 14px", fontSize: 13 }}
          placeholder="Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      {activePanel === "courses" && (
        <button
          className="btn btn-primary"
          onClick={() => setCourseModal({ mode: "create" })}
        >
          + Create Course
        </button>
      )}
      {activePanel === "reports" && courseList.length > 0 && (
        <button
          className="btn btn-ghost"
          onClick={() => {
            exportAllCoursesReport(
              courses,
              enrollments,
              `${dept}_Courses_Report.csv`,
            );
            showToast("Department report exported.");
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
      role="hod"
      user={guard.user}
      activeId={activePanel}
      title={title}
      subtitle={activePanel === "overview" ? `${dept} department overview` : sub}
      actions={topbarActions}
      sidebarExtras={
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
            style={{ fontSize: 13, fontWeight: 700, color: "var(--green-light)" }}
          >
            {dept}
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
              label="Total Courses"
              value={courseList.length}
              Icon={BookOpen}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label="Active Courses"
              value={activeCourses.length}
              Icon={Activity}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Lecturers"
              value={lecturerList.length}
              Icon={UserCheck}
              color="var(--yellow-dark)"
              bg="var(--yellow-bg)"
            />
            <StatCard
              label="Total Enrolled"
              value={totalEnrolled}
              Icon={GraduationCap}
              color="var(--green)"
              bg="var(--green-bg)"
            />
          </StatGrid>

          {alerts.length > 0 && (
            <div
              className="alert alert-warning"
              style={{ marginBottom: 20, alignItems: "center" }}
            >
              <Bell size={16} style={{ flexShrink: 0 }} />
              <span style={{ flex: 1 }}>
                {alerts.length} item{alerts.length !== 1 ? "s" : ""} need
                {alerts.length === 1 ? "s" : ""} your attention in {dept}.
              </span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => goPanel("alerts")}
              >
                Review
              </button>
            </div>
          )}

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
                  Average Attendance per Course
                </div>
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  Department-wide attendance against the {ELIGIBILITY_THRESHOLD}%
                  eligibility line
                </p>
                <ResponsiveContainer width="100%" height={210}>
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
                    <Tooltip contentStyle={CHART_TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <ReferenceLine
                      y={ELIGIBILITY_THRESHOLD}
                      stroke="var(--yellow-dark)"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <Bar dataKey="Avg %" fill="#48cae4" radius={[4, 4, 0, 0]} />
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
                  Across every course in {dept}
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
            title="Your Courses"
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
                tone="green"
                title="No courses yet"
                message="Create your first course, then share its enrollment key with students."
                action={
                  <button
                    className="btn btn-primary"
                    onClick={() => setCourseModal({ mode: "create" })}
                  >
                    Create a course
                  </button>
                }
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Lecturer</th>
                      <th>Period</th>
                      <th>Enrolled</th>
                      <th>Sessions</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courseList.slice(0, 6).map(([id, c]) => (
                      <tr
                        key={id}
                        className="row-link"
                        onClick={() => router.push(`/dashboard/hod/courses/${id}`)}
                      >
                        <td>
                          <div style={{ fontWeight: 600 }}>{c.courseName}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {c.courseCode || "—"}
                          </div>
                        </td>
                        <td style={{ color: "var(--text-muted)", fontSize: 13 }}>
                          {c.assignedLecturerName || "—"}
                        </td>
                        <td style={{ fontSize: 13 }}>
                          {formatDate(c.startDate)} → {formatDate(c.endDate)}
                        </td>
                        <td>{Object.keys(enrollments[id] || {}).length}</td>
                        <td>{sortedSessions(id, sessions).length}</td>
                        <td>
                          <StatusBadge status={c.status} />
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

      {/* ═══ Courses ═══ */}
      {activePanel === "courses" && (
        <div className="fade-in">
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
              flexWrap: "wrap",
            }}
          >
            {[
              { label: `All (${courseList.length})`, filter: "all" },
              { label: `Active (${activeCourses.length})`, filter: "active" },
              { label: `Pending (${pendingCourses.length})`, filter: "pending" },
              { label: `Ended (${endedCourses.length})`, filter: "ended" },
            ].map((t) => (
              <button
                key={t.filter}
                className={`btn btn-sm ${statusFilter === t.filter ? "btn-primary" : "btn-ghost"}`}
                style={{ border: "none" }}
                onClick={() => setStatusFilter(t.filter)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {filteredCourses.length === 0 ? (
            <div className="card">
              <EmptyState
                Icon={BookOpen}
                tone="green"
                title={
                  courseList.length === 0
                    ? "No courses yet"
                    : "No courses match this filter"
                }
                message={
                  courseList.length === 0
                    ? 'Click "Create Course" to add the first course for your department.'
                    : "Try a different status filter or search term."
                }
                action={
                  courseList.length === 0 && (
                    <button
                      className="btn btn-primary"
                      onClick={() => setCourseModal({ mode: "create" })}
                    >
                      Create a course
                    </button>
                  )
                }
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
              {filteredCourses.map(([id, c]) => {
                const s = courseStats(id, enrollments);
                return (
                  <div key={id} className="card card-hover" style={{ padding: 20 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 10,
                        marginBottom: 12,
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

                    <div className="field-grid field-grid-2" style={{ marginBottom: 14 }}>
                      {[
                        { label: "Lecturer", value: c.assignedLecturerName || "—" },
                        { label: "Enrolled", value: s.enrolled },
                        { label: "Start", value: formatDate(c.startDate) },
                        { label: "End", value: formatDate(c.endDate) },
                        {
                          label: "Time",
                          value: `${c.startTime || "—"} – ${c.endTime || "—"}`,
                        },
                        {
                          label: "Days",
                          value:
                            (c.days || []).map((d) => d.slice(0, 3)).join(", ") ||
                            "—",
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

                    {s.enrolled > 0 && (
                      <div style={{ marginBottom: 14 }}>
                        <div
                          style={{
                            fontSize: 10,
                            color: "var(--text-muted)",
                            textTransform: "uppercase",
                            letterSpacing: "0.5px",
                            marginBottom: 5,
                          }}
                        >
                          Average Attendance
                        </div>
                        <PctBar pct={s.avgPct} />
                      </div>
                    )}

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
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ flexShrink: 0 }}
                        onClick={() => copyKey(c.enrollmentKey)}
                      >
                        <Copy size={13} />
                      </button>
                    </div>

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => router.push(`/dashboard/hod/courses/${id}`)}
                      >
                        <Eye size={13} /> View
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          setCourseModal({ mode: "edit", courseId: id, course: c })
                        }
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => openQuick("extend", id, c)}
                      >
                        <CalendarDays size={13} /> Extend
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => openQuick("reassign", id, c)}
                      >
                        <UserCheck size={13} /> Reassign
                      </button>
                      {c.status === "pending" && (
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => deleteCourse(id, c)}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══ Lecturers ═══ */}
      {activePanel === "lecturers" && (
        <div className="card fade-in table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Staff ID</th>
                <th>Courses</th>
                <th>Students</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {lecturerList
                .filter(([, u]) => matches(u))
                .map(([uid, u]) => {
                  const assigned = courseList.filter(
                    ([, c]) => c.assignedLecturer === uid,
                  );
                  const taught = assigned.reduce(
                    (a, [id]) => a + Object.keys(enrollments[id] || {}).length,
                    0,
                  );
                  return (
                    <tr
                      key={uid}
                      className="row-link"
                      onClick={() => router.push(`/dashboard/hod/lecturers/${uid}`)}
                    >
                      <td>
                        <div
                          style={{ display: "flex", alignItems: "center", gap: 10 }}
                        >
                          <Avatar name={u.name} size={32} />
                          <span style={{ fontWeight: 600 }}>{u.name}</span>
                        </div>
                      </td>
                      <td style={{ color: "var(--text-muted)", fontSize: 13 }}>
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
                          {assigned.length} course
                          {assigned.length !== 1 ? "s" : ""}
                        </span>
                      </td>
                      <td>{taught}</td>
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
            </tbody>
          </table>
          {lecturerList.filter(([, u]) => matches(u)).length === 0 && (
            <EmptyState
              Icon={UserCheck}
              title={search ? "No matching lecturers" : "No lecturers yet"}
              message={
                search
                  ? "Try a different search term."
                  : `No lecturer accounts exist for ${dept}. Ask the system administrator to create them.`
              }
            />
          )}
        </div>
      )}

      {/* ═══ Students ═══ */}
      {activePanel === "students" && (
        <div className="card fade-in table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Student ID</th>
                <th>RFID Card</th>
                <th>Year</th>
                <th>Courses</th>
                <th style={{ minWidth: 150 }}>Avg Attendance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {studentList
                .filter(([, u]) => matches(u))
                .map(([uid, u]) => {
                  const mine = courseList.filter(
                    ([id]) => enrollments[id]?.[u.studentId],
                  );
                  const avg = mine.length
                    ? Math.round(
                        mine.reduce(
                          (a, [id]) =>
                            a +
                            (enrollments[id][u.studentId].attendancePercentage ??
                              0),
                          0,
                        ) / mine.length,
                      )
                    : null;
                  return (
                    <tr
                      key={uid}
                      className="row-link"
                      onClick={() => router.push(`/dashboard/hod/students/${uid}`)}
                    >
                      <td>
                        <div
                          style={{ display: "flex", alignItems: "center", gap: 10 }}
                        >
                          <Avatar
                            name={u.name}
                            size={32}
                            from="var(--green)"
                            to="var(--green-dark)"
                          />
                          <span style={{ fontWeight: 600 }}>{u.name}</span>
                        </div>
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
                          <span className="badge badge-red">No card</span>
                        )}
                      </td>
                      <td>Year {u.year || "1"}</td>
                      <td>
                        <span className="badge badge-cyan">
                          {mine.length} course{mine.length !== 1 ? "s" : ""}
                        </span>
                      </td>
                      <td>
                        {avg === null ? (
                          <span style={{ fontSize: 12, color: "var(--text-faint)" }}>
                            Not enrolled
                          </span>
                        ) : (
                          <PctBar pct={avg} />
                        )}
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
            </tbody>
          </table>
          {studentList.filter(([, u]) => matches(u)).length === 0 && (
            <EmptyState
              Icon={GraduationCap}
              tone="green"
              title={search ? "No matching students" : "No students yet"}
              message={
                search
                  ? "Try a different search term."
                  : `No student accounts exist for ${dept}. Ask the system administrator to create them.`
              }
            />
          )}
        </div>
      )}

      {/* ═══ Reports ═══ */}
      {activePanel === "reports" && (
        <div className="fade-in">
          {courseList.length === 0 ? (
            <div className="card">
              <EmptyState
                Icon={BarChart3}
                tone="green"
                title="No reports yet"
                message="Create courses and hold sessions to see attendance reports here."
              />
            </div>
          ) : (
            <>
              <StatGrid columns={4}>
                <StatCard
                  label="Courses Reporting"
                  value={courseList.length}
                  Icon={BookOpen}
                  color="var(--green)"
                  bg="var(--green-bg)"
                />
                <StatCard
                  label="Students Enrolled"
                  value={totalEnrolled}
                  Icon={GraduationCap}
                  color="var(--cyan)"
                  bg="var(--cyan-bg)"
                />
                <StatCard
                  label="Exam Eligible"
                  value={totalEligible}
                  Icon={ShieldCheck}
                  color="var(--green)"
                  bg="var(--green-bg)"
                />
                <StatCard
                  label="At Risk"
                  value={totalIneligible}
                  Icon={AlertTriangle}
                  color="var(--danger)"
                  bg="var(--danger-bg)"
                />
              </StatGrid>

              <div className="card" style={{ padding: 20, marginBottom: 24 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 15,
                  }}
                >
                  Eligibility Breakdown by Course
                </div>
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  Enrolled students split into eligible and ineligible
                </p>
                <ResponsiveContainer width="100%" height={230}>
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
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={CHART_TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="eligible"
                      name="Eligible"
                      stackId="a"
                      fill="#38b000"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="ineligible"
                      name="Ineligible"
                      stackId="a"
                      fill="#e63946"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(330px, 1fr))",
                  gap: 16,
                }}
              >
                {courseList.map(([id, c]) => {
                  const s = courseStats(id, enrollments);
                  const held = sortedSessions(id, sessions).length;
                  const planned =
                    c.totalPlannedClasses ||
                    calcTotalPlanned(c.startDate, c.endDate, c.days || []);
                  return (
                    <div key={id} className="card" style={{ padding: 20 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 10,
                          marginBottom: 16,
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
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted)",
                              marginTop: 2,
                            }}
                          >
                            {c.assignedLecturerName || "No lecturer"} · {held}/
                            {planned} sessions
                          </div>
                        </div>
                        <StatusBadge status={c.status} />
                      </div>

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
                              color: pctColor(s.avgPct),
                            }}
                          >
                            {s.enrolled ? `${s.avgPct}%` : "—"}
                          </span>
                        </div>
                        <PctBar pct={s.avgPct} showLabel={false} />
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr 1fr",
                          gap: 8,
                          marginBottom: 14,
                        }}
                      >
                        {[
                          {
                            label: "Enrolled",
                            value: s.enrolled,
                            color: "var(--cyan)",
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
                                color: x.color,
                              }}
                            >
                              {x.value}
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
                              {x.label}
                            </div>
                          </div>
                        ))}
                      </div>

                      <button
                        className="btn btn-ghost btn-full btn-sm"
                        onClick={() => router.push(`/dashboard/hod/courses/${id}`)}
                      >
                        <Eye size={13} /> Open full report
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══ Notifications ═══ */}
      {activePanel === "alerts" && (
        <div className="fade-in">
          {alerts.length === 0 ? (
            <div className="card">
              <EmptyState
                Icon={CheckCircle2}
                tone="green"
                title="Nothing needs your attention"
                message="Every course has a lecturer, and no student is below the eligibility threshold."
              />
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {alerts.map((a) => (
                <div
                  key={a.key}
                  className="card"
                  style={{
                    padding: "14px 18px",
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    borderLeft: `3px solid ${
                      a.level === "error"
                        ? "var(--danger)"
                        : a.level === "warning"
                          ? "var(--yellow-dark)"
                          : "var(--cyan)"
                    }`,
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background:
                        a.level === "error"
                          ? "var(--danger-bg)"
                          : a.level === "warning"
                            ? "var(--yellow-bg)"
                            : "var(--cyan-bg)",
                    }}
                  >
                    <a.Icon
                      size={17}
                      color={
                        a.level === "error"
                          ? "var(--danger)"
                          : a.level === "warning"
                            ? "var(--yellow-dark)"
                            : "var(--cyan-dark)"
                      }
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{a.title}</div>
                    <div
                      style={{
                        fontSize: 12.5,
                        color: "var(--text-muted)",
                        marginTop: 2,
                      }}
                    >
                      {a.detail}
                    </div>
                  </div>
                  {a.href && (
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ flexShrink: 0 }}
                      onClick={() => router.push(a.href)}
                    >
                      Open
                    </button>
                  )}
                </div>
              ))}
            </div>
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
              <Avatar
                name={guard.user.name}
                size={66}
                from="var(--green)"
                to="var(--green-dark)"
              />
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
                  className="badge badge-green"
                  style={{ marginTop: 8, fontSize: 11 }}
                >
                  Head of Department
                </span>
              </div>
            </div>

            <FieldGrid columns={2}>
              <Field label="Full Name" value={guard.user.name} />
              <Field label="Email Address" value={guard.user.email} />
              <Field label="Department" value={dept} />
              <Field label="Staff ID" value={guard.user.staffId || "—"} mono />
              <Field label="Courses" value={courseList.length} />
              <Field label="Students" value={studentList.length} />
              <Field label="Lecturers" value={lecturerList.length} />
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

      {/* ═══ Modals ═══ */}
      {courseModal && (
        <CourseFormModal
          mode={courseModal.mode}
          courseId={courseModal.courseId}
          course={courseModal.course}
          courses={courses}
          lecturers={lecturers}
          rooms={rooms}
          currentUser={guard.user}
          onClose={() => setCourseModal(null)}
          onSaved={(msg) => showToast(msg)}
        />
      )}

      {quickModal && (
        <Modal
          title={
            quickModal.type === "extend"
              ? "Extend Course End Date"
              : "Reassign Lecturer"
          }
          subtitle={quickModal.course.courseName}
          onClose={() => setQuickModal(null)}
          maxWidth={430}
        >
          {quickError && (
            <div className="alert alert-error" style={{ marginBottom: 16 }}>
              {quickError}
            </div>
          )}

          {quickModal.type === "extend" ? (
            <>
              <label className="form-label">New End Date *</label>
              <input
                className="form-input"
                type="date"
                min={quickModal.course.startDate}
                value={quickForm.newEndDate || ""}
                onChange={(e) =>
                  setQuickForm({ newEndDate: e.target.value })
                }
              />
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginTop: 8,
                  lineHeight: 1.6,
                }}
              >
                Current end date: {formatDate(quickModal.course.endDate)}.
                Extending adds planned sessions, which lowers everyone&apos;s
                percentage until the extra classes are held.
              </p>
            </>
          ) : (
            <>
              <label className="form-label">Lecturer *</label>
              <select
                className="form-select"
                value={quickForm.newLecturer || ""}
                onChange={(e) => setQuickForm({ newLecturer: e.target.value })}
              >
                <option value="">Select Lecturer</option>
                {lecturerList.map(([id, l]) => (
                  <option key={id} value={id}>
                    {l.name}
                  </option>
                ))}
              </select>
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginTop: 8,
                }}
              >
                The new lecturer immediately gains access to this course&apos;s
                sessions and reports.
              </p>
            </>
          )}

          <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
            <button
              className="btn btn-ghost"
              style={{ flex: 1 }}
              onClick={() => setQuickModal(null)}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 2 }}
              onClick={saveQuick}
              disabled={saving}
            >
              {saving ? (
                <>
                  <span className="spinner" /> Saving...
                </>
              ) : (
                "Save"
              )}
            </button>
          </div>
        </Modal>
      )}

      <ConfirmDialog dialog={confirm} onClose={() => setConfirm(null)} />
      <Toast toast={toast} />
    </DashboardShell>
  );
}
