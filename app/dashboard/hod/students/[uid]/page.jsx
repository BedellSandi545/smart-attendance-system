"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CreditCard,
  Download,
  GraduationCap,
  ShieldCheck,
  TrendingUp,
  UserX,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ELIGIBILITY_THRESHOLD,
  calcTotalPlanned,
  formatDate,
  formatDateTime,
  pctColor,
  studentSessionHistory,
} from "@/lib/attendance";
import { exportStudentHistory } from "@/lib/csv";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import {
  Avatar,
  BackLink,
  EligibilityBadge,
  EmptyState,
  ErrorBanner,
  ErrorScreen,
  Field,
  FieldGrid,
  LoadingScreen,
  PctBar,
  PresenceBadge,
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
  enrollments: "/Enrollments",
  sessions: "/ClassSessions",
  attendance: "/Attendance",
};

const BACK = "/dashboard/hod?panel=students";

export default function HodStudentDetailPage({ params }) {
  const { uid } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("hod");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );
  const { toast, showToast } = useToast();
  const [openCourse, setOpenCourse] = useState(null);

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading student..." color="var(--green)" />;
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
  const enrollments = data.enrollments || {};
  const sessions = data.sessions || {};
  const attendance = data.attendance || {};

  const student = users[uid];
  const inScope =
    student &&
    student.role === "student" &&
    student.department === guard.user.department;

  const enrolled = inScope
    ? Object.entries(courses)
        .filter(
          ([id, c]) =>
            c.department === guard.user.department &&
            enrollments[id]?.[student.studentId],
        )
        .map(([id, course]) => {
          const enroll = enrollments[id][student.studentId];
          const totalPlanned =
            course.totalPlannedClasses ||
            calcTotalPlanned(course.startDate, course.endDate, course.days || []);
          return { id, course, enroll, totalPlanned };
        })
    : [];

  const avgPct = enrolled.length
    ? Math.round(
        enrolled.reduce((a, e) => a + (e.enroll.attendancePercentage ?? 0), 0) /
          enrolled.length,
      )
    : 0;
  const eligibleCount = enrolled.filter(
    (e) => e.enroll.eligibleForExam !== false,
  ).length;
  const atRisk = enrolled.filter((e) => e.enroll.eligibleForExam === false);

  const chartData = enrolled.map((e) => ({
    name: (e.course.courseCode || e.course.courseName).slice(0, 12),
    pct: Math.round(e.enroll.attendancePercentage ?? 0),
  }));

  return (
    <DashboardShell
      role="hod"
      user={guard.user}
      activeId="students"
      title={student?.name || "Student"}
      subtitle={
        student
          ? `${student.studentId || "No student ID"} · Year ${student.year || "1"}`
          : "Student profile"
      }
    >
      <BackLink label="Back to Students" onClick={() => router.push(BACK)} />
      <ErrorBanner message={error} onDismiss={clearError} />

      {!inScope ? (
        <div className="card">
          <EmptyState
            Icon={UserX}
            tone={loading ? "cyan" : "danger"}
            title={
              loading
                ? "Loading student..."
                : student
                  ? "Student outside your department"
                  : "Student not found"
            }
            message={
              loading
                ? "Fetching this student's record from the database."
                : student
                  ? "You can only view students who belong to your own department."
                  : "This account no longer exists — it may have been deleted."
            }
            action={
              !loading && (
                <button className="btn btn-primary" onClick={() => router.push(BACK)}>
                  Back to Students
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Identity */}
          <div className="card" style={{ padding: 24, marginBottom: 20 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 18,
                flexWrap: "wrap",
                marginBottom: 22,
              }}
            >
              <Avatar
                name={student.name}
                size={64}
                from="var(--green)"
                to="var(--green-dark)"
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 800,
                    fontSize: 21,
                  }}
                >
                  {student.name}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {student.email}
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                  <span className="badge badge-cyan">
                    Year {student.year || "1"}
                  </span>
                  <span
                    className={`badge ${student.active !== false ? "badge-green" : "badge-red"}`}
                  >
                    {student.active !== false ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>
            </div>

            <FieldGrid columns={3}>
              <Field
                label="Student ID"
                value={student.studentId || "Not assigned"}
                accent="cyan"
                mono
              />
              <Field
                label="RFID Card UID"
                value={student.rfidUid || "Not assigned"}
                accent="green"
                mono
              />
              <Field label="Department" value={student.department} />
              <Field label="Phone" value={student.phone || "—"} />
              <Field label="Registered" value={formatDateTime(student.createdAt)} />
              <Field label="Enrolled Courses" value={enrolled.length} />
            </FieldGrid>

            {!student.rfidUid && (
              <div
                className="alert alert-warning"
                style={{ marginTop: 18, alignItems: "center" }}
              >
                <CreditCard size={16} style={{ flexShrink: 0 }} />
                No RFID card is linked to this student, so the reader cannot mark
                them present. Ask the system administrator to assign a card UID.
              </div>
            )}
          </div>

          <StatGrid columns={3}>
            <StatCard
              label="Enrolled Courses"
              value={enrolled.length}
              Icon={BookOpen}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Average Attendance"
              value={enrolled.length ? `${avgPct}%` : "—"}
              Icon={TrendingUp}
              color={pctColor(avgPct)}
              bg="var(--surface-alt)"
            />
            <StatCard
              label="Exam Eligible In"
              value={`${eligibleCount} / ${enrolled.length}`}
              Icon={ShieldCheck}
              color="var(--green)"
              bg="var(--green-bg)"
            />
          </StatGrid>

          {atRisk.length > 0 && (
            <div className="alert alert-error" style={{ marginBottom: 20 }}>
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>
                Below the {ELIGIBILITY_THRESHOLD}% threshold in{" "}
                <strong>
                  {atRisk.map((e) => e.course.courseName).join(", ")}
                </strong>{" "}
                — not eligible for CAT or final examinations in{" "}
                {atRisk.length === 1 ? "that course" : "those courses"}.
              </span>
            </div>
          )}

          {/* Attendance chart */}
          {chartData.length > 0 && (
            <div className="card" style={{ padding: 20, marginBottom: 20 }}>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  fontSize: 15,
                }}
              >
                Attendance by Course
              </div>
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginBottom: 16,
                }}
              >
                Percentage of all planned sessions attended, against the{" "}
                {ELIGIBILITY_THRESHOLD}% eligibility line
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
                    formatter={(v) => [`${v}%`, "Attendance"]}
                  />
                  <ReferenceLine
                    y={ELIGIBILITY_THRESHOLD}
                    stroke="var(--yellow-dark)"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                  />
                  <Bar dataKey="pct" name="Attendance %" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          entry.pct >= 75
                            ? "#38b000"
                            : entry.pct >= ELIGIBILITY_THRESHOLD
                              ? "#fcf300"
                              : "#e63946"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Per-course records */}
          <SectionCard
            title={`Course Records (${enrolled.length})`}
            subtitle="Open a course to see the session-by-session history"
            padded={false}
          >
            {enrolled.length === 0 ? (
              <EmptyState
                Icon={GraduationCap}
                title="No enrollments"
                message="This student has not joined any course in your department."
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Lecturer</th>
                      <th style={{ minWidth: 170 }}>Attendance</th>
                      <th>Attended</th>
                      <th>Eligibility</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {enrolled.map(({ id, course, enroll, totalPlanned }) => (
                      <tr key={id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{course.courseName}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {course.courseCode || "—"}
                          </div>
                        </td>
                        <td style={{ fontSize: 13, color: "var(--text-muted)" }}>
                          {course.assignedLecturerName || "—"}
                        </td>
                        <td>
                          <PctBar pct={enroll.attendancePercentage ?? 0} />
                        </td>
                        <td style={{ fontSize: 13 }}>
                          {enroll.attendedClasses || 0} / {totalPlanned}
                        </td>
                        <td>
                          <EligibilityBadge
                            eligible={enroll.eligibleForExam !== false}
                          />
                        </td>
                        <td>
                          <StatusBadge status={course.status} />
                        </td>
                        <td>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              setOpenCourse(openCourse === id ? null : id)
                            }
                          >
                            {openCourse === id ? "Hide" : "Sessions"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {openCourse && (
              <div
                style={{
                  borderTop: "1px solid var(--border)",
                  padding: "16px 20px",
                  background: "var(--surface-alt)",
                }}
              >
                {(() => {
                  const course = courses[openCourse];
                  const history = studentSessionHistory(
                    openCourse,
                    student.studentId,
                    sessions,
                    attendance,
                  );
                  return (
                    <>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 12,
                          marginBottom: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: "0.6px",
                            color: "var(--text-muted)",
                          }}
                        >
                          Session history — {course?.courseName}
                        </div>
                        {history.length > 0 && (
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              exportStudentHistory(
                                course,
                                student.name,
                                student.studentId,
                                history,
                              );
                              showToast("Session history exported.");
                            }}
                          >
                            <Download size={13} /> Export CSV
                          </button>
                        )}
                      </div>

                      {history.length === 0 ? (
                        <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                          No sessions have been held for this course yet.
                        </div>
                      ) : (
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                            maxHeight: 300,
                            overflowY: "auto",
                          }}
                        >
                          {history.map((h) => (
                            <div
                              key={h.sessionId}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                                padding: "9px 12px",
                                borderRadius: 8,
                                background: "var(--surface)",
                                border: "1px solid var(--border)",
                              }}
                            >
                              <div style={{ fontSize: 13, fontWeight: 600 }}>
                                {formatDate(h.date)}
                              </div>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 10,
                                }}
                              >
                                {h.scanTime && (
                                  <span
                                    style={{
                                      fontSize: 11,
                                      color: "var(--text-muted)",
                                      fontFamily: "monospace",
                                    }}
                                  >
                                    {new Date(h.scanTime).toLocaleTimeString()}
                                  </span>
                                )}
                                <PresenceBadge present={h.status === "present"} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </SectionCard>
        </>
      )}

      <Toast toast={toast} />
    </DashboardShell>
  );
}
