"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, remove } from "firebase/database";
import {
  BookOpen,
  CalendarDays,
  Copy,
  Download,
  GraduationCap,
  Pencil,
  ShieldCheck,
  Trash2,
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
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { db } from "@/lib/firebase";
import { friendlyError } from "@/lib/errors";
import {
  ELIGIBILITY_THRESHOLD,
  calcTotalPlanned,
  courseStats,
  formatDate,
  sessionStats,
  sortedSessions,
} from "@/lib/attendance";
import { exportCourseReport, exportEligibilityReport } from "@/lib/csv";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import CourseFormModal from "@/components/CourseFormModal";
import {
  BackLink,
  ConfirmDialog,
  EligibilityBadge,
  EmptyState,
  ErrorBanner,
  ErrorScreen,
  Field,
  FieldGrid,
  LoadingScreen,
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

const BACK = "/dashboard/hod?panel=courses";

const CHART_TOOLTIP = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--text)",
};

export default function HodCourseDetailPage({ params }) {
  const { courseId } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("hod");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [confirm, setConfirm] = useState(null);
  const [editing, setEditing] = useState(false);

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading course..." color="var(--green)" />;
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

  const users = data.users || {};
  const courses = data.courses || {};
  const rooms = data.rooms || {};
  const enrollments = data.enrollments || {};
  const sessions = data.sessions || {};
  const attendance = data.attendance || {};

  const course = courses[courseId];
  const inScope = course && course.department === guard.user.department;

  /* HOD-scoped helpers */
  const deptLecturers = Object.fromEntries(
    Object.entries(users).filter(
      ([, u]) => u.role === "lecturer" && u.department === guard.user.department,
    ),
  );
  const deptRooms = Object.fromEntries(
    Object.entries(rooms).filter(
      ([, r]) => !r.department || r.department === guard.user.department,
    ),
  );
  const deptCourses = Object.fromEntries(
    Object.entries(courses).filter(
      ([, c]) => c.department === guard.user.department,
    ),
  );

  const stats = courseStats(courseId, enrollments);
  const courseSessions = inScope ? sortedSessions(courseId, sessions) : [];
  const totalPlanned = inScope
    ? course.totalPlannedClasses ||
      calcTotalPlanned(course.startDate, course.endDate, course.days || [])
    : 0;

  const uidByStudentId = {};
  Object.entries(users).forEach(([uid, u]) => {
    if (u.studentId) uidByStudentId[u.studentId] = uid;
  });

  const sessionChartData = courseSessions.map(([sessionId, s]) => {
    const st = sessionStats(courseId, sessionId, enrollments, attendance);
    return {
      name: (s.date || "—").slice(5),
      Present: st.present,
      Absent: st.absent,
      pct: st.pct,
    };
  });

  const eligibilityPie = [
    { name: "Eligible", value: stats.eligible, color: "#38b000" },
    { name: "Ineligible", value: stats.ineligible, color: "#e63946" },
  ].filter((d) => d.value > 0);

  const deleteCourse = () => {
    setConfirm({
      title: "Delete course",
      danger: true,
      confirmLabel: "Delete course",
      message: `Delete "${course.courseName}"? Its enrollments, sessions and attendance records are removed too. This cannot be undone.`,
      onConfirm: async () => {
        try {
          await Promise.all([
            remove(ref(db, `/Courses/${courseId}`)),
            remove(ref(db, `/Enrollments/${courseId}`)),
            remove(ref(db, `/ClassSessions/${courseId}`)),
            remove(ref(db, `/Attendance/${courseId}`)),
          ]);
          showToast("Course deleted.");
          router.push(BACK);
        } catch (err) {
          showToast(friendlyError(err, "Could not delete the course."), "error");
        }
      },
    });
  };

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(course.enrollmentKey);
      showToast("Enrollment key copied to clipboard.");
    } catch {
      showToast(
        `Copy failed — the key is ${course.enrollmentKey}`,
        "warning",
      );
    }
  };

  const actions = inScope ? (
    <>
      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
        <Pencil size={13} /> Edit
      </button>
      <button
        className="btn btn-ghost btn-sm"
        onClick={() =>
          exportCourseReport(course, courseId, enrollments, sessions, attendance)
        }
      >
        <Download size={13} /> Attendance CSV
      </button>
      <button
        className="btn btn-ghost btn-sm"
        onClick={() => exportEligibilityReport(course, courseId, enrollments)}
      >
        <ShieldCheck size={13} /> Eligibility CSV
      </button>
      {course.status === "pending" && (
        <button className="btn btn-danger btn-sm" onClick={deleteCourse}>
          <Trash2 size={13} /> Delete
        </button>
      )}
    </>
  ) : null;

  return (
    <DashboardShell
      role="hod"
      user={guard.user}
      activeId="courses"
      title={course?.courseName || "Course"}
      subtitle={
        course
          ? `${course.courseCode || "No code"} · ${
              (course.days || []).map((d) => d.slice(0, 3)).join(", ") || "No days"
            } · ${course.startTime || "—"}–${course.endTime || "—"}`
          : "Course detail"
      }
      actions={actions}
    >
      <BackLink label="Back to Courses" onClick={() => router.push(BACK)} />
      <ErrorBanner message={error} onDismiss={clearError} />

      {!inScope ? (
        <div className="card">
          <EmptyState
            Icon={BookOpen}
            tone={loading ? "cyan" : "danger"}
            title={
              loading
                ? "Loading course..."
                : course
                  ? "Course outside your department"
                  : "Course not found"
            }
            message={
              loading
                ? "Fetching this course from the database."
                : course
                  ? "You can only view courses that belong to your own department."
                  : "This course no longer exists — it may have been deleted."
            }
            action={
              !loading && (
                <button className="btn btn-primary" onClick={() => router.push(BACK)}>
                  Back to Courses
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          <StatGrid columns={4}>
            <StatCard
              label="Enrolled"
              value={stats.enrolled}
              Icon={Users}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Sessions Held"
              value={`${courseSessions.length} / ${totalPlanned}`}
              Icon={CalendarDays}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label="Avg Attendance"
              value={stats.enrolled ? `${stats.avgPct}%` : "—"}
              Icon={GraduationCap}
              color="var(--yellow-dark)"
              bg="var(--yellow-bg)"
            />
            <StatCard
              label="Exam Eligible"
              value={`${stats.eligible} / ${stats.enrolled}`}
              Icon={ShieldCheck}
              color="var(--green)"
              bg="var(--green-bg)"
            />
          </StatGrid>

          {/* Course facts */}
          <div className="card" style={{ padding: 22, marginBottom: 20 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                marginBottom: 18,
                flexWrap: "wrap",
              }}
            >
              <h3
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 15,
                  fontWeight: 700,
                  margin: 0,
                }}
              >
                Course Details
              </h3>
              <StatusBadge status={course.status} />
            </div>

            <FieldGrid columns={3}>
              <Field label="Lecturer" value={course.assignedLecturerName || "—"} />
              <Field label="Department" value={course.department} />
              <Field
                label="Room"
                value={rooms[course.roomId]?.name || course.roomId || "Not assigned"}
              />
              <Field label="Start Date" value={formatDate(course.startDate)} />
              <Field label="End Date" value={formatDate(course.endDate)} />
              <Field
                label="Time"
                value={`${course.startTime || "—"} – ${course.endTime || "—"}`}
              />
              <Field
                label="Class Days"
                value={(course.days || []).join(", ") || "—"}
              />
              <Field label="Planned Sessions" value={totalPlanned} />
              <Field
                label="Sessions To Stay Eligible"
                value={Math.ceil(totalPlanned / 2)}
              />
            </FieldGrid>

            <div
              style={{
                marginTop: 18,
                padding: "12px 16px",
                background: "var(--yellow-bg)",
                border: "1px solid var(--yellow-light)",
                borderRadius: 9,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div>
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
                    fontSize: 20,
                    fontWeight: 700,
                    color: "#4a4400",
                    letterSpacing: 3,
                  }}
                >
                  {course.enrollmentKey}
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={copyKey}>
                <Copy size={13} /> Copy
              </button>
            </div>
          </div>

          {/* Charts */}
          {stats.enrolled > 0 && (
            <div className="chart-grid">
              <div className="card" style={{ padding: 20 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 15,
                  }}
                >
                  Attendance per Session
                </div>
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  How many enrolled students were present at each class held
                </p>
                {sessionChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart
                      data={sessionChartData}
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
                      <Bar dataKey="Present" fill="#38b000" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Absent" fill="#e63946" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div
                    style={{
                      height: 220,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--text-muted)",
                      fontSize: 13,
                    }}
                  >
                    No sessions held yet
                  </div>
                )}
              </div>

              <div className="card" style={{ padding: 20 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 15,
                  }}
                >
                  Exam Eligibility
                </div>
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  Students at or above the {ELIGIBILITY_THRESHOLD}% threshold
                </p>
                {eligibilityPie.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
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
                      height: 220,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--text-muted)",
                      fontSize: 13,
                    }}
                  >
                    No eligibility data yet
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Enrolled students */}
          <SectionCard
            title={`Enrolled Students (${stats.enrolled})`}
            subtitle="Select a student to open their full attendance profile"
            padded={false}
          >
            {stats.enrolled === 0 ? (
              <EmptyState
                Icon={GraduationCap}
                title="No students enrolled"
                message={`Share the enrollment key ${course.enrollmentKey} with your students so they can join.`}
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Student ID</th>
                      <th style={{ minWidth: 170 }}>Attendance</th>
                      <th>Attended</th>
                      <th>Eligibility</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.entries.map(([studentId, e]) => {
                      const uid = uidByStudentId[studentId];
                      return (
                        <tr
                          key={studentId}
                          className={uid ? "row-link" : undefined}
                          onClick={
                            uid
                              ? () => router.push(`/dashboard/hod/students/${uid}`)
                              : undefined
                          }
                        >
                          <td style={{ fontWeight: 600 }}>
                            {e.studentName || studentId}
                          </td>
                          <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                            {studentId}
                          </td>
                          <td>
                            <PctBar pct={e.attendancePercentage ?? 0} />
                          </td>
                          <td style={{ fontSize: 13 }}>
                            {e.attendedClasses || 0} / {totalPlanned}
                          </td>
                          <td>
                            <EligibilityBadge
                              eligible={e.eligibleForExam !== false}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* Sessions */}
          <SectionCard
            title={`Session History (${courseSessions.length})`}
            subtitle="Every class the lecturer has marked for this course"
            padded={false}
          >
            {courseSessions.length === 0 ? (
              <EmptyState
                Icon={CalendarDays}
                title="No sessions yet"
                message="Sessions appear here once the lecturer starts marking classes."
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Present</th>
                      <th>Absent</th>
                      <th style={{ minWidth: 170 }}>Session Attendance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...courseSessions].reverse().map(([sessionId, s]) => {
                      const st = sessionStats(
                        courseId,
                        sessionId,
                        enrollments,
                        attendance,
                      );
                      return (
                        <tr key={sessionId}>
                          <td style={{ fontWeight: 600 }}>{formatDate(s.date)}</td>
                          <td>
                            <span className="badge badge-green">{st.present}</span>
                          </td>
                          <td>
                            <span className="badge badge-red">{st.absent}</span>
                          </td>
                          <td>
                            <PctBar pct={st.pct} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      )}

      {editing && inScope && (
        <CourseFormModal
          mode="edit"
          courseId={courseId}
          course={course}
          courses={deptCourses}
          lecturers={deptLecturers}
          rooms={deptRooms}
          currentUser={guard.user}
          onClose={() => setEditing(false)}
          onSaved={(msg) => showToast(msg)}
        />
      )}

      <ConfirmDialog dialog={confirm} onClose={() => setConfirm(null)} />
      <Toast toast={toast} />
    </DashboardShell>
  );
}
