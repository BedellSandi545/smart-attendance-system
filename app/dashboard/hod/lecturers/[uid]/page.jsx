"use client";

import { use } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Download, GraduationCap, ShieldCheck, UserX } from "lucide-react";
import {
  courseStats,
  formatDate,
  formatDateTime,
  pctColor,
  sortedSessions,
} from "@/lib/attendance";
import { exportAllCoursesReport } from "@/lib/csv";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import {
  Avatar,
  BackLink,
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
  enrollments: "/Enrollments",
  sessions: "/ClassSessions",
};

const BACK = "/dashboard/hod?panel=lecturers";

export default function HodLecturerDetailPage({ params }) {
  const { uid } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("hod");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );
  const { toast, showToast } = useToast();

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading lecturer..." color="var(--green)" />;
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

  const lecturer = users[uid];
  const inScope =
    lecturer &&
    lecturer.role === "lecturer" &&
    lecturer.department === guard.user.department;

  const assigned = inScope
    ? Object.entries(courses).filter(([, c]) => c.assignedLecturer === uid)
    : [];
  const assignedMap = Object.fromEntries(assigned);

  const totalStudents = assigned.reduce(
    (a, [id]) => a + Object.keys(enrollments[id] || {}).length,
    0,
  );
  const totalSessions = assigned.reduce(
    (a, [id]) => a + sortedSessions(id, sessions).length,
    0,
  );
  const activeCount = assigned.filter(([, c]) => c.status === "active").length;
  const overallAvg = (() => {
    const withStudents = assigned
      .map(([id]) => courseStats(id, enrollments))
      .filter((s) => s.enrolled > 0);
    if (!withStudents.length) return 0;
    return Math.round(
      withStudents.reduce((a, s) => a + s.avgPct, 0) / withStudents.length,
    );
  })();

  const actions = inScope && assigned.length > 0 ? (
    <button
      className="btn btn-ghost btn-sm"
      onClick={() => {
        exportAllCoursesReport(
          assignedMap,
          enrollments,
          `${lecturer.name.replace(/\s+/g, "_")}_Courses.csv`,
        );
        showToast("Course summary exported.");
      }}
    >
      <Download size={13} /> Export Summary
    </button>
  ) : null;

  return (
    <DashboardShell
      role="hod"
      user={guard.user}
      activeId="lecturers"
      title={lecturer?.name || "Lecturer"}
      subtitle={
        lecturer ? lecturer.staffId || lecturer.email : "Lecturer profile"
      }
      actions={actions}
    >
      <BackLink label="Back to Lecturers" onClick={() => router.push(BACK)} />
      <ErrorBanner message={error} onDismiss={clearError} />

      {!inScope ? (
        <div className="card">
          <EmptyState
            Icon={UserX}
            tone={loading ? "cyan" : "danger"}
            title={
              loading
                ? "Loading lecturer..."
                : lecturer
                  ? "Lecturer outside your department"
                  : "Lecturer not found"
            }
            message={
              loading
                ? "Fetching this lecturer's record from the database."
                : lecturer
                  ? "You can only view lecturers who belong to your own department."
                  : "This account no longer exists — it may have been deleted."
            }
            action={
              !loading && (
                <button className="btn btn-primary" onClick={() => router.push(BACK)}>
                  Back to Lecturers
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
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
                name={lecturer.name}
                size={64}
                from="var(--cyan)"
                to="var(--cyan-dark)"
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 800,
                    fontSize: 21,
                  }}
                >
                  {lecturer.name}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {lecturer.email}
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                  <span className="badge badge-yellow">Lecturer</span>
                  <span
                    className={`badge ${lecturer.active !== false ? "badge-green" : "badge-red"}`}
                  >
                    {lecturer.active !== false ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>
            </div>

            <FieldGrid columns={3}>
              <Field label="Staff ID" value={lecturer.staffId || "—"} mono />
              <Field label="Department" value={lecturer.department} />
              <Field label="Phone" value={lecturer.phone || "—"} />
              <Field label="Registered" value={formatDateTime(lecturer.createdAt)} />
              <Field label="Courses Assigned" value={assigned.length} />
              <Field label="Sessions Held" value={totalSessions} />
            </FieldGrid>
          </div>

          <StatGrid columns={4}>
            <StatCard
              label="Courses"
              value={assigned.length}
              Icon={BookOpen}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label="Active Courses"
              value={activeCount}
              Icon={ShieldCheck}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Students Taught"
              value={totalStudents}
              Icon={GraduationCap}
              color="var(--yellow-dark)"
              bg="var(--yellow-bg)"
            />
            <StatCard
              label="Avg Attendance"
              value={overallAvg ? `${overallAvg}%` : "—"}
              Icon={BookOpen}
              color={pctColor(overallAvg)}
              bg="var(--surface-alt)"
            />
          </StatGrid>

          <SectionCard
            title={`Assigned Courses (${assigned.length})`}
            subtitle="Select a course to open its full attendance report"
            padded={false}
          >
            {assigned.length === 0 ? (
              <EmptyState
                Icon={BookOpen}
                title="No courses assigned"
                message="Assign this lecturer to a course from the Courses panel."
                action={
                  <button
                    className="btn btn-primary"
                    onClick={() => router.push("/dashboard/hod?panel=courses")}
                  >
                    Go to Courses
                  </button>
                }
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Period</th>
                      <th>Days</th>
                      <th>Enrolled</th>
                      <th>Sessions</th>
                      <th style={{ minWidth: 160 }}>Avg Attendance</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assigned.map(([id, c]) => {
                      const stats = courseStats(id, enrollments);
                      return (
                        <tr
                          key={id}
                          className="row-link"
                          onClick={() =>
                            router.push(`/dashboard/hod/courses/${id}`)
                          }
                        >
                          <td>
                            <div style={{ fontWeight: 600 }}>{c.courseName}</div>
                            <div
                              style={{ fontSize: 11, color: "var(--text-muted)" }}
                            >
                              {c.courseCode || "—"}
                            </div>
                          </td>
                          <td style={{ fontSize: 13 }}>
                            {formatDate(c.startDate)} → {formatDate(c.endDate)}
                          </td>
                          <td style={{ fontSize: 13 }}>
                            {(c.days || []).map((d) => d.slice(0, 3)).join(", ") ||
                              "—"}
                          </td>
                          <td>{stats.enrolled}</td>
                          <td>{sortedSessions(id, sessions).length}</td>
                          <td>
                            {stats.enrolled ? (
                              <PctBar pct={stats.avgPct} />
                            ) : (
                              <span
                                style={{ fontSize: 12, color: "var(--text-faint)" }}
                              >
                                No students yet
                              </span>
                            )}
                          </td>
                          <td>
                            <StatusBadge status={c.status} />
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

      <Toast toast={toast} />
    </DashboardShell>
  );
}
