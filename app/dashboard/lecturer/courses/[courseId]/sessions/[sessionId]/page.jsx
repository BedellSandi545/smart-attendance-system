"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  Download,
  Search,
  UserCheck,
  UserX,
  XCircle,
} from "lucide-react";
import { friendlyError } from "@/lib/errors";
import {
  formatDate,
  formatTimeOnly,
  sessionStats,
} from "@/lib/attendance";
import { correctAttendance } from "@/lib/session";
import { exportSessionReport } from "@/lib/csv";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import {
  BackLink,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  ErrorScreen,
  LoadingScreen,
  PctBar,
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

export default function SessionDetailPage({ params }) {
  const { courseId, sessionId } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("lecturer");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [confirm, setConfirm] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [savingFor, setSavingFor] = useState(null);

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading session..." color="var(--cyan)" />;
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
  const session = sessions[courseId]?.[sessionId];
  const inScope =
    course && course.assignedLecturer === guard.user.uid && Boolean(session);

  const backHref = `/dashboard/lecturer/courses/${courseId}`;
  const records = attendance[courseId]?.[sessionId] || {};
  const stats = sessionStats(courseId, sessionId, enrollments, attendance);
  const isOpen = course?.activeSessionId === sessionId;
  const sessionFinalized = Boolean(session?.finalizedAt) || !isOpen;

  const uidByStudentId = {};
  Object.entries(users).forEach(([uid, u]) => {
    if (u.studentId) uidByStudentId[u.studentId] = uid;
  });

  const roster = Object.entries(enrollments[courseId] || {})
    .map(([studentId, enrollment]) => ({
      studentId,
      enrollment,
      present: records[studentId]?.status === "present",
      scanTime: records[studentId]?.scanTime || null,
      manual: Boolean(records[studentId]?.markedManually),
      uid: uidByStudentId[studentId],
      name: enrollment.studentName || studentId,
    }))
    .filter((r) => {
      if (filter === "present" && !r.present) return false;
      if (filter === "absent" && r.present) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.studentId.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const toggle = (row) => {
    const makePresent = !row.present;
    setConfirm({
      title: makePresent ? "Mark present" : "Mark absent",
      danger: !makePresent,
      confirmLabel: makePresent ? "Mark present" : "Mark absent",
      message: `Record ${row.name} as ${makePresent ? "present" : "absent"} for ${formatDate(
        session.date,
      )}?${
        sessionFinalized
          ? " Their attendance percentage and exam eligibility will be recalculated."
          : ""
      } This is saved as a manual correction.`,
      onConfirm: async () => {
        setSavingFor(row.studentId);
        try {
          await correctAttendance({
            courseId,
            course,
            sessionId,
            studentId: row.studentId,
            present: makePresent,
            enrollment: row.enrollment,
            sessionFinalized,
          });
          showToast(
            `${row.name} marked ${makePresent ? "present" : "absent"}.`,
          );
        } catch (err) {
          showToast(
            friendlyError(err, "Could not update the attendance record."),
            "error",
          );
        } finally {
          setSavingFor(null);
        }
      },
    });
  };

  const actions = inScope ? (
    <button
      className="btn btn-ghost btn-sm"
      onClick={() =>
        exportSessionReport(
          course,
          courseId,
          sessionId,
          session.date,
          enrollments,
          attendance,
        )
      }
    >
      <Download size={13} /> Export CSV
    </button>
  ) : null;

  return (
    <DashboardShell
      role="lecturer"
      user={guard.user}
      activeId="history"
      title={session ? formatDate(session.date) : "Session"}
      subtitle={
        course ? `${course.courseName} · ${course.courseCode || "No code"}` : "Session detail"
      }
      actions={actions}
    >
      <BackLink
        label="Back to Course"
        onClick={() => router.push(backHref)}
      />
      <ErrorBanner message={error} onDismiss={clearError} />

      {!inScope ? (
        <div className="card">
          <EmptyState
            Icon={CalendarDays}
            tone={loading ? "cyan" : "danger"}
            title={loading ? "Loading session..." : "Session not found"}
            message={
              loading
                ? "Fetching this session from the database."
                : "This session does not exist, or it belongs to a course that is not assigned to you."
            }
            action={
              !loading && (
                <button
                  className="btn btn-primary"
                  onClick={() => router.push("/dashboard/lecturer?panel=history")}
                >
                  Back to Attendance History
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          <StatGrid columns={4}>
            <StatCard
              label="Present"
              value={stats.present}
              Icon={UserCheck}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label="Absent"
              value={stats.absent}
              Icon={UserX}
              color="var(--danger)"
              bg="var(--danger-bg)"
            />
            <StatCard
              label="Enrolled"
              value={stats.total}
              Icon={CalendarDays}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Session Rate"
              value={`${stats.pct}%`}
              Icon={CheckCircle2}
              color="var(--yellow-dark)"
              bg="var(--yellow-bg)"
            />
          </StatGrid>

          <div className="card" style={{ padding: 20, marginBottom: 20 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
                marginBottom: 12,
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
                  {formatDate(session.date)}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {isOpen
                    ? "This session is still open — end it from the course page to finalise attendance."
                    : session.finalizedAt
                      ? `Finalised ${formatTimeOnly(session.finalizedAt)}`
                      : "Closed"}
                </div>
              </div>
              <span
                className={`badge ${isOpen ? "badge-yellow" : "badge-gray"}`}
              >
                {isOpen ? "Open" : "Finalised"}
              </span>
            </div>
            <PctBar pct={stats.pct} />
          </div>

          <SectionCard
            title={`Register (${stats.total})`}
            subtitle="Use the buttons on the right to correct a record when a card would not scan"
            padded={false}
            actions={
              <>
                <div style={{ position: "relative" }}>
                  <Search
                    size={14}
                    style={{
                      position: "absolute",
                      left: 12,
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--text-faint)",
                    }}
                  />
                  <input
                    className="form-input"
                    style={{
                      padding: "8px 12px 8px 32px",
                      fontSize: 13,
                      width: 200,
                    }}
                    placeholder="Search students..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                {[
                  { id: "all", label: "All" },
                  { id: "present", label: "Present" },
                  { id: "absent", label: "Absent" },
                ].map((f) => (
                  <button
                    key={f.id}
                    className={`btn btn-sm ${filter === f.id ? "btn-primary" : "btn-ghost"}`}
                    onClick={() => setFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </>
            }
          >
            {roster.length === 0 ? (
              <EmptyState
                Icon={UserX}
                title="No students match"
                message={
                  stats.total === 0
                    ? "No students were enrolled when this session was held."
                    : "Try a different search term or filter."
                }
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Student ID</th>
                      <th>Scan Time</th>
                      <th>Status</th>
                      <th>Correction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.map((row) => (
                      <tr key={row.studentId}>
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
                                width: 30,
                                height: 30,
                                borderRadius: "50%",
                                flexShrink: 0,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                background: row.present
                                  ? "var(--green)"
                                  : "var(--surface-alt)",
                                color: row.present ? "#fff" : "var(--text-muted)",
                              }}
                            >
                              {row.present ? (
                                <CheckCircle2 size={15} />
                              ) : (
                                <XCircle size={15} />
                              )}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600 }}>{row.name}</div>
                              {row.manual && (
                                <div
                                  style={{
                                    fontSize: 10,
                                    color: "var(--text-muted)",
                                  }}
                                >
                                  Manually corrected
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                          {row.studentId}
                        </td>
                        <td style={{ fontSize: 13, color: "var(--text-muted)" }}>
                          {row.scanTime ? formatTimeOnly(row.scanTime) : "—"}
                        </td>
                        <td>
                          <span
                            className={`badge ${row.present ? "badge-green" : "badge-red"}`}
                          >
                            {row.present ? "Present" : "Absent"}
                          </span>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              className={`btn btn-sm ${row.present ? "btn-danger" : "btn-primary"}`}
                              onClick={() => toggle(row)}
                              disabled={savingFor === row.studentId}
                            >
                              {savingFor === row.studentId
                                ? "Saving..."
                                : row.present
                                  ? "Mark absent"
                                  : "Mark present"}
                            </button>
                            {row.uid && (
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() =>
                                  router.push(
                                    `/dashboard/lecturer/courses/${courseId}/students/${row.uid}`,
                                  )
                                }
                              >
                                History
                              </button>
                            )}
                          </div>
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

      <ConfirmDialog dialog={confirm} onClose={() => setConfirm(null)} />
      <Toast toast={toast} />
    </DashboardShell>
  );
}
