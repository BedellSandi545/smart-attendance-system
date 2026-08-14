"use client";

import { use } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CreditCard,
  Download,
  ShieldCheck,
  TrendingUp,
  UserX,
} from "lucide-react";
import {
  ELIGIBILITY_THRESHOLD,
  calcTotalPlanned,
  formatDate,
  formatTimeOnly,
  pctColor,
  studentSessionHistory,
} from "@/lib/attendance";
import { exportStudentHistory } from "@/lib/csv";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import {
  AttendanceRing,
  Avatar,
  BackLink,
  EligibilityBadge,
  EmptyState,
  ErrorBanner,
  ErrorScreen,
  Field,
  FieldGrid,
  LoadingScreen,
  PresenceBadge,
  SectionCard,
  StatCard,
  StatGrid,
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

export default function LecturerStudentDetailPage({ params }) {
  const { courseId, uid } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("lecturer");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );
  const { toast, showToast } = useToast();

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading student..." color="var(--cyan)" />;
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

  const course = courses[courseId];
  const student = users[uid];
  const enrollment =
    student?.studentId && enrollments[courseId]?.[student.studentId];
  const inScope =
    course && course.assignedLecturer === guard.user.uid && Boolean(enrollment);

  const backHref = `/dashboard/lecturer/courses/${courseId}`;

  const totalPlanned = inScope
    ? calcTotalPlanned(course.startDate, course.endDate, course.days || [])
    : 0;
  const history = inScope
    ? studentSessionHistory(courseId, student.studentId, sessions, attendance)
    : [];
  const attended = history.filter((h) => h.status === "present").length;
  const pct = Math.round(enrollment?.attendancePercentage ?? 0);
  const eligible = enrollment?.eligibleForExam !== false;
  const sessionsNeeded = Math.max(
    0,
    Math.ceil(totalPlanned / 2) - (enrollment?.attendedClasses || 0),
  );

  const actions = inScope && history.length > 0 ? (
    <button
      className="btn btn-ghost btn-sm"
      onClick={() => {
        exportStudentHistory(course, student.name, student.studentId, history);
        showToast("Session history exported.");
      }}
    >
      <Download size={13} /> Export History
    </button>
  ) : null;

  return (
    <DashboardShell
      role="lecturer"
      user={guard.user}
      activeId="courses"
      title={student?.name || "Student"}
      subtitle={
        course ? `${course.courseName} · attendance record` : "Student record"
      }
      actions={actions}
    >
      <BackLink label="Back to Course" onClick={() => router.push(backHref)} />
      <ErrorBanner message={error} onDismiss={clearError} />

      {!inScope ? (
        <div className="card">
          <EmptyState
            Icon={UserX}
            tone={loading ? "cyan" : "danger"}
            title={loading ? "Loading student..." : "Record not available"}
            message={
              loading
                ? "Fetching this student's attendance from the database."
                : "This student is not enrolled in this course, or the course is not assigned to you."
            }
            action={
              !loading && (
                <button
                  className="btn btn-primary"
                  onClick={() => router.push(backHref)}
                >
                  Back to Course
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Header */}
          <div className="card" style={{ padding: 24, marginBottom: 20 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 20,
                flexWrap: "wrap",
                marginBottom: 22,
              }}
            >
              <Avatar name={student.name} size={60} />
              <div style={{ flex: 1, minWidth: 200 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 800,
                    fontSize: 20,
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
                  <EligibilityBadge eligible={eligible} />
                </div>
              </div>
              <AttendanceRing pct={pct} size={88} />
            </div>

            <FieldGrid columns={3}>
              <Field
                label="Student ID"
                value={student.studentId}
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
              <Field
                label="Enrolled On"
                value={
                  enrollment.enrolledAt
                    ? formatDate(
                        new Date(enrollment.enrolledAt).toISOString().slice(0, 10),
                      )
                    : "—"
                }
              />
              <Field
                label="Last Scan"
                value={
                  enrollment.lastScan
                    ? `${formatDate(
                        String(enrollment.lastScan).slice(0, 10),
                      )} at ${formatTimeOnly(enrollment.lastScan)}`
                    : "Never scanned"
                }
              />
              <Field label="Phone" value={student.phone || "—"} />
            </FieldGrid>

            {!student.rfidUid && (
              <div
                className="alert alert-warning"
                style={{ marginTop: 18, alignItems: "center" }}
              >
                <CreditCard size={16} style={{ flexShrink: 0 }} />
                This student has no RFID card assigned, so the reader cannot mark
                them present. Mark them manually from a session page and ask the
                administrator to issue a card.
              </div>
            )}
          </div>

          <StatGrid columns={4}>
            <StatCard
              label="Attendance"
              value={`${pct}%`}
              Icon={TrendingUp}
              color={pctColor(pct)}
              bg="var(--surface-alt)"
            />
            <StatCard
              label="Sessions Attended"
              value={`${enrollment.attendedClasses || 0} / ${totalPlanned}`}
              Icon={CalendarDays}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Classes Held So Far"
              value={`${attended} / ${history.length}`}
              Icon={CalendarDays}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label={eligible ? "Eligibility" : "Sessions Still Needed"}
              value={eligible ? "Eligible" : sessionsNeeded}
              Icon={ShieldCheck}
              color={eligible ? "var(--green)" : "var(--danger)"}
              bg={eligible ? "var(--green-bg)" : "var(--danger-bg)"}
            />
          </StatGrid>

          {!eligible && (
            <div className="alert alert-error" style={{ marginBottom: 20 }}>
              <ShieldCheck size={16} style={{ flexShrink: 0 }} />
              <span>
                Below the {ELIGIBILITY_THRESHOLD}% threshold. {student.name} needs{" "}
                <strong>{sessionsNeeded}</strong> more attended session
                {sessionsNeeded !== 1 ? "s" : ""} out of the {totalPlanned}{" "}
                planned to qualify for CAT and final examinations.
              </span>
            </div>
          )}

          <SectionCard
            title={`Session History (${history.length})`}
            subtitle="Every class held for this course, newest first"
            padded={false}
          >
            {history.length === 0 ? (
              <EmptyState
                Icon={CalendarDays}
                title="No sessions held yet"
                message="Once you start marking classes, each one appears here."
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Scan Time</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.sessionId}>
                        <td style={{ fontWeight: 600 }}>{formatDate(h.date)}</td>
                        <td>
                          <PresenceBadge present={h.status === "present"} />
                        </td>
                        <td style={{ fontSize: 13, color: "var(--text-muted)" }}>
                          {h.scanTime ? formatTimeOnly(h.scanTime) : "—"}
                        </td>
                        <td>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              router.push(
                                `/dashboard/lecturer/courses/${courseId}/sessions/${h.sessionId}`,
                              )
                            }
                          >
                            Open session
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      )}

      <Toast toast={toast} />
    </DashboardShell>
  );
}
