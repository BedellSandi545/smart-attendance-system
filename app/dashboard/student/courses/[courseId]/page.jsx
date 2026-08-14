"use client";

import { use } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ShieldCheck,
  TrendingUp,
  User,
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
  StatusBadge,
  Toast,
  useToast,
} from "@/components/ui";

const PATHS = {
  courses: "/Courses",
  rooms: "/Rooms",
  enrollments: "/Enrollments",
  sessions: "/ClassSessions",
  attendance: "/Attendance",
};

const BACK = "/dashboard/student?panel=courses";

export default function StudentCourseDetailPage({ params }) {
  const { courseId } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("student");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );
  const { toast, showToast } = useToast();

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading course..." color="var(--cyan)" />;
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

  const courses = data.courses || {};
  const rooms = data.rooms || {};
  const enrollments = data.enrollments || {};
  const sessions = data.sessions || {};
  const attendance = data.attendance || {};

  const studentId = guard.user.studentId;
  const course = courses[courseId];
  const enrollment = studentId && enrollments[courseId]?.[studentId];
  const inScope = Boolean(course && enrollment);

  const totalPlanned = inScope
    ? calcTotalPlanned(course.startDate, course.endDate, course.days || [])
    : 0;
  const history = inScope
    ? studentSessionHistory(courseId, studentId, sessions, attendance)
    : [];
  const attendedSoFar = history.filter((h) => h.status === "present").length;
  const pct = Math.round(enrollment?.attendancePercentage ?? 0);
  const eligible = enrollment?.eligibleForExam !== false;
  const requiredSessions = Math.ceil(totalPlanned / 2);
  const stillNeeded = Math.max(
    0,
    requiredSessions - (enrollment?.attendedClasses || 0),
  );
  const remainingSessions = Math.max(0, totalPlanned - history.length);
  const canStillQualify = stillNeeded <= remainingSessions;

  const actions = inScope && history.length > 0 ? (
    <button
      className="btn btn-ghost btn-sm"
      onClick={() => {
        exportStudentHistory(course, guard.user.name, studentId, history);
        showToast("Your attendance history was downloaded.");
      }}
    >
      <Download size={13} /> Download My Record
    </button>
  ) : null;

  return (
    <DashboardShell
      role="student"
      user={guard.user}
      activeId="courses"
      title={course?.courseName || "Course"}
      subtitle={
        course
          ? `${course.courseCode || "No code"} · ${course.assignedLecturerName || "No lecturer assigned"}`
          : "Course detail"
      }
      actions={actions}
    >
      <BackLink label="Back to My Courses" onClick={() => router.push(BACK)} />
      <ErrorBanner message={error} onDismiss={clearError} />

      {!inScope ? (
        <div className="card">
          <EmptyState
            Icon={BookOpen}
            tone={loading ? "cyan" : "danger"}
            title={loading ? "Loading course..." : "Not enrolled"}
            message={
              loading
                ? "Fetching your attendance record for this course."
                : "You are not enrolled in this course, or it no longer exists."
            }
            action={
              !loading && (
                <button className="btn btn-cyan" onClick={() => router.push(BACK)}>
                  Back to My Courses
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Headline attendance */}
          <div
            className="card"
            style={{ padding: 24, marginBottom: 20, overflow: "hidden" }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 24,
                flexWrap: "wrap",
              }}
            >
              <AttendanceRing pct={pct} size={104} />
              <div style={{ flex: 1, minWidth: 240 }}>
                <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                  <StatusBadge status={course.status} />
                  <EligibilityBadge eligible={eligible} />
                </div>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 800,
                    fontSize: 20,
                    marginBottom: 4,
                  }}
                >
                  {course.courseName}
                </div>
                <p
                  style={{
                    fontSize: 13.5,
                    color: "var(--text-muted)",
                    lineHeight: 1.6,
                  }}
                >
                  You have attended{" "}
                  <strong style={{ color: pctColor(pct) }}>
                    {enrollment.attendedClasses || 0}
                  </strong>{" "}
                  of the <strong>{totalPlanned}</strong> sessions planned for this
                  course. You need <strong>{requiredSessions}</strong> to sit the
                  CAT and final examinations.
                </p>
              </div>
            </div>
          </div>

          {/* Eligibility guidance */}
          {eligible ? (
            <div className="alert alert-success" style={{ marginBottom: 20 }}>
              <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
              <span>
                You are currently <strong>eligible</strong> for the CAT and final
                examination in this course. Keep attending to stay above the{" "}
                {ELIGIBILITY_THRESHOLD}% threshold.
              </span>
            </div>
          ) : (
            <div
              className={`alert ${canStillQualify ? "alert-warning" : "alert-error"}`}
              style={{ marginBottom: 20 }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>
                {canStillQualify ? (
                  <>
                    You are below the {ELIGIBILITY_THRESHOLD}% threshold. Attend{" "}
                    <strong>{stillNeeded}</strong> more session
                    {stillNeeded !== 1 ? "s" : ""} — {remainingSessions} are still
                    scheduled — to become eligible.
                  </>
                ) : (
                  <>
                    Only {remainingSessions} session
                    {remainingSessions !== 1 ? "s remain" : " remains"} but you
                    need {stillNeeded} more to reach {ELIGIBILITY_THRESHOLD}%.
                    Speak to your lecturer or Head of Department as soon as
                    possible.
                  </>
                )}
              </span>
            </div>
          )}

          <StatGrid columns={4}>
            <StatCard
              label="Attendance"
              value={`${pct}%`}
              Icon={TrendingUp}
              color={pctColor(pct)}
              bg="var(--surface-alt)"
            />
            <StatCard
              label="Classes Held"
              value={`${attendedSoFar} / ${history.length}`}
              Icon={CalendarDays}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Sessions Remaining"
              value={remainingSessions}
              Icon={Clock}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label={eligible ? "Exam Status" : "Sessions Needed"}
              value={eligible ? "Eligible" : stillNeeded}
              Icon={ShieldCheck}
              color={eligible ? "var(--green)" : "var(--danger)"}
              bg={eligible ? "var(--green-bg)" : "var(--danger-bg)"}
            />
          </StatGrid>

          {/* Course info */}
          <div className="card" style={{ padding: 22, marginBottom: 20 }}>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 15,
                fontWeight: 700,
                marginBottom: 16,
              }}
            >
              Course Information
            </h3>
            <FieldGrid columns={3}>
              <Field
                label="Lecturer"
                value={course.assignedLecturerName || "Not assigned"}
              />
              <Field label="Department" value={course.department} />
              <Field
                label="Room"
                value={rooms[course.roomId]?.name || course.roomId || "Not assigned"}
              />
              <Field
                label="Class Days"
                value={(course.days || []).join(", ") || "—"}
              />
              <Field
                label="Time"
                value={`${course.startTime || "—"} – ${course.endTime || "—"}`}
              />
              <Field
                label="Period"
                value={`${formatDate(course.startDate)} → ${formatDate(course.endDate)}`}
              />
              <Field
                label="Your Student ID"
                value={studentId}
                accent="cyan"
                mono
              />
              <Field
                label="Your RFID Card"
                value={guard.user.rfidUid || "Not assigned"}
                accent="green"
                mono
              />
              <Field
                label="Last Scan"
                value={
                  enrollment.lastScan
                    ? `${formatDate(
                        String(enrollment.lastScan).slice(0, 10),
                      )} at ${formatTimeOnly(enrollment.lastScan)}`
                    : "No scan recorded yet"
                }
              />
            </FieldGrid>

            {!guard.user.rfidUid && (
              <div
                className="alert alert-warning"
                style={{ marginTop: 18, alignItems: "center" }}
              >
                <CreditCard size={16} style={{ flexShrink: 0 }} />
                No RFID card is linked to your account, so the reader cannot mark
                you present. Contact your system administrator before the next
                class.
              </div>
            )}
          </div>

          {/* Session history */}
          <SectionCard
            title={`My Attendance History (${history.length})`}
            subtitle="Every class held for this course, newest first"
            padded={false}
          >
            {history.length === 0 ? (
              <EmptyState
                Icon={CalendarDays}
                title="No classes held yet"
                message="Your attendance appears here after your lecturer holds the first session."
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Your Scan Time</th>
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 12,
              color: "var(--text-muted)",
              padding: "0 4px 20px",
            }}
          >
            <User size={13} />
            If a record looks wrong, ask your lecturer to review that session —
            they can correct it.
          </div>
        </>
      )}

      <Toast toast={toast} />
    </DashboardShell>
  );
}
