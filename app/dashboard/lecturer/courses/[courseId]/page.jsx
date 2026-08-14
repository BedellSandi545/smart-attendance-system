"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, update } from "firebase/database";
import {
  BookOpen,
  CalendarDays,
  Copy,
  Download,
  GraduationCap,
  Play,
  Radio,
  ShieldCheck,
  Square,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { db } from "@/lib/firebase";
import { AppError, friendlyError } from "@/lib/errors";
import {
  calcTotalPlanned,
  courseStats,
  formatDate,
  hasLiveSession,
  sessionStats,
  sortedSessions,
} from "@/lib/attendance";
import { finalizeClassSession, startClassSession } from "@/lib/session";
import { exportCourseReport, exportEligibilityReport } from "@/lib/csv";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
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

const BACK = "/dashboard/lecturer?panel=courses";

export default function LecturerCourseDetailPage({ params }) {
  const { courseId } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("lecturer");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [newEndDate, setNewEndDate] = useState("");
  const [extendError, setExtendError] = useState("");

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

  const users = data.users || {};
  const courses = data.courses || {};
  const rooms = data.rooms || {};
  const enrollments = data.enrollments || {};
  const sessions = data.sessions || {};
  const attendance = data.attendance || {};

  const course = courses[courseId];
  const inScope = course && course.assignedLecturer === guard.user.uid;

  const stats = courseStats(courseId, enrollments);
  const courseSessions = inScope ? sortedSessions(courseId, sessions) : [];
  const totalPlanned = inScope
    ? calcTotalPlanned(course.startDate, course.endDate, course.days || [])
    : 0;
  const live = inScope && hasLiveSession(course);

  const uidByStudentId = {};
  Object.entries(users).forEach(([uid, u]) => {
    if (u.studentId) uidByStudentId[u.studentId] = uid;
  });

  const chartData = courseSessions.map(([sessionId, s]) => {
    const st = sessionStats(courseId, sessionId, enrollments, attendance);
    return { name: (s.date || "—").slice(5), Present: st.present, Absent: st.absent };
  });

  /* ── Actions ───────────────────────────────────────────── */

  const startSession = async () => {
    setBusy(true);
    try {
      await startClassSession(courseId, course, enrollments);
      showToast("Class session started — students can now scan their cards.");
    } catch (err) {
      showToast(friendlyError(err, "Could not start the session."), "error");
    } finally {
      setBusy(false);
    }
  };

  const endSession = () => {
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
            course,
            enrollments,
          );
          showToast(
            `Session finalised — ${result.presentCount} of ${result.total} students present.`,
          );
        } catch (err) {
          showToast(friendlyError(err, "Could not finalise the session."), "error");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const startCourse = () => {
    setConfirm({
      title: "Start course",
      danger: false,
      confirmLabel: "Start course",
      message:
        "Students will be able to enroll and attendance sessions can be held once this course is active.",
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

  const endCourse = () => {
    setConfirm({
      title: "End course",
      danger: true,
      confirmLabel: "End course",
      message:
        "This permanently ends the course. No further attendance can be taken and students keep their final eligibility. This cannot be undone.",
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
    setExtendError("");
    try {
      if (!newEndDate) throw new AppError("Please choose a new end date.");
      if (newEndDate < course.endDate) {
        throw new AppError(
          "The new end date must be on or after the current end date.",
        );
      }
      await update(ref(db, `/Courses/${courseId}`), {
        endDate: newEndDate,
        totalPlannedClasses: calcTotalPlanned(
          course.startDate,
          newEndDate,
          course.days || [],
        ),
      });
      showToast("Course end date extended.");
      setExtendOpen(false);
    } catch (err) {
      setExtendError(friendlyError(err, "Could not extend the course."));
    }
  };

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(course.enrollmentKey);
      showToast("Enrollment key copied to clipboard.");
    } catch {
      showToast(`Copy failed — the key is ${course.enrollmentKey}`, "warning");
    }
  };

  const actions = inScope ? (
    <>
      {course.status === "active" && (
        <button
          className="btn btn-cyan btn-sm"
          onClick={() => router.push("/dashboard/lecturer?panel=attendance")}
        >
          <Radio size={13} /> Take Attendance
        </button>
      )}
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
    </>
  ) : null;

  return (
    <DashboardShell
      role="lecturer"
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
      <BackLink label="Back to My Courses" onClick={() => router.push(BACK)} />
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
                  ? "Course not assigned to you"
                  : "Course not found"
            }
            message={
              loading
                ? "Fetching this course from the database."
                : course
                  ? "You can only open courses your Head of Department has assigned to you."
                  : "This course no longer exists — it may have been deleted."
            }
            action={
              !loading && (
                <button className="btn btn-primary" onClick={() => router.push(BACK)}>
                  Back to My Courses
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Session control */}
          <div
            className="card"
            style={{
              padding: 20,
              marginBottom: 20,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
              borderColor: live ? "var(--green)" : "var(--border)",
              background: live ? "var(--green-bg)" : "var(--surface)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              {live && (
                <div
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    background: "var(--green)",
                    animation: "pulse 1s infinite",
                    flexShrink: 0,
                  }}
                />
              )}
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 15,
                    color: live ? "var(--green-dark)" : "var(--text)",
                  }}
                >
                  {live
                    ? "Session in progress"
                    : course.status === "active"
                      ? "No session open today"
                      : `Course is ${course.status}`}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {live
                    ? `Started for ${formatDate(course.classTodayDate)} — students can scan now`
                    : course.status === "active"
                      ? "Start a session, then scan cards from the Take Attendance panel"
                      : course.status === "pending"
                        ? "Start the course before holding sessions"
                        : "This course has ended"}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {course.status === "pending" && (
                <button className="btn btn-primary btn-sm" onClick={startCourse}>
                  <Play size={13} /> Start Course
                </button>
              )}
              {course.status === "active" && (
                <>
                  {live ? (
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={endSession}
                      disabled={busy}
                    >
                      <Square size={13} /> End Session
                    </button>
                  ) : (
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={startSession}
                      disabled={busy}
                    >
                      <Play size={13} /> Start Session
                    </button>
                  )}
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setNewEndDate(course.endDate || "");
                      setExtendError("");
                      setExtendOpen(true);
                    }}
                  >
                    <CalendarDays size={13} /> Extend
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={endCourse}>
                    <Square size={13} /> End Course
                  </button>
                </>
              )}
            </div>
          </div>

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

          {/* Facts */}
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
              <Field label="Department" value={course.department} />
              <Field
                label="Room"
                value={rooms[course.roomId]?.name || course.roomId || "Not assigned"}
              />
              <Field label="Head of Department" value={course.hodName || "—"} />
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

            {course.enrollmentKey && (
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
            )}
          </div>

          {/* Chart */}
          {chartData.length > 0 && (
            <div className="card" style={{ padding: 20, marginBottom: 20 }}>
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
                Present and absent counts for every class you have held
              </p>
              <ResponsiveContainer width="100%" height={220}>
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
                  <Tooltip
                    contentStyle={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      fontSize: 12,
                      color: "var(--text)",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Present" fill="#38b000" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Absent" fill="#e63946" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Students */}
          <SectionCard
            title={`Enrolled Students (${stats.enrolled})`}
            subtitle="Select a student to see every session they attended or missed"
            padded={false}
          >
            {stats.enrolled === 0 ? (
              <EmptyState
                Icon={GraduationCap}
                title="No students enrolled"
                message={
                  course.enrollmentKey
                    ? `Share the enrollment key ${course.enrollmentKey} so students can join.`
                    : "Students join using the enrollment key from your HOD."
                }
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Student ID</th>
                      <th>RFID Card</th>
                      <th style={{ minWidth: 170 }}>Attendance</th>
                      <th>Attended</th>
                      <th>Eligibility</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.entries.map(([studentId, e]) => {
                      const uid = uidByStudentId[studentId];
                      const rfid = uid ? users[uid]?.rfidUid : null;
                      return (
                        <tr
                          key={studentId}
                          className={uid ? "row-link" : undefined}
                          onClick={
                            uid
                              ? () =>
                                  router.push(
                                    `/dashboard/lecturer/courses/${courseId}/students/${uid}`,
                                  )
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
                            {rfid ? (
                              <code
                                style={{
                                  fontSize: 12,
                                  color: "var(--cyan-dark)",
                                  background: "var(--cyan-bg)",
                                  padding: "2px 8px",
                                  borderRadius: 4,
                                }}
                              >
                                {rfid}
                              </code>
                            ) : (
                              <span
                                className="badge badge-red"
                                title="This student cannot be scanned"
                              >
                                No card
                              </span>
                            )}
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
            subtitle="Open a session to review or correct its register"
            padded={false}
          >
            {courseSessions.length === 0 ? (
              <EmptyState
                Icon={CalendarDays}
                title="No sessions yet"
                message="Start a session on a class day to begin recording attendance."
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Present</th>
                      <th>Absent</th>
                      <th style={{ minWidth: 160 }}>Session Attendance</th>
                      <th>State</th>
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
                      const isOpen = course.activeSessionId === sessionId;
                      return (
                        <tr
                          key={sessionId}
                          className="row-link"
                          onClick={() =>
                            router.push(
                              `/dashboard/lecturer/courses/${courseId}/sessions/${sessionId}`,
                            )
                          }
                        >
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
                          <td>
                            <span
                              className={`badge ${isOpen ? "badge-yellow" : "badge-gray"}`}
                            >
                              {isOpen ? "Open" : "Finalised"}
                            </span>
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

      {extendOpen && (
        <Modal
          title="Extend Course End Date"
          subtitle={`Current end date: ${formatDate(course.endDate)}`}
          onClose={() => setExtendOpen(false)}
          maxWidth={430}
        >
          {extendError && (
            <div className="alert alert-error" style={{ marginBottom: 16 }}>
              {extendError}
            </div>
          )}
          <label className="form-label">New End Date *</label>
          <input
            className="form-input"
            type="date"
            min={course.endDate}
            value={newEndDate}
            onChange={(e) => setNewEndDate(e.target.value)}
          />
          <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8 }}>
            Extending adds more planned sessions, which lowers everyone&apos;s
            current percentage until the extra classes are held.
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 22 }}>
            <button
              className="btn btn-ghost"
              style={{ flex: 1 }}
              onClick={() => setExtendOpen(false)}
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
