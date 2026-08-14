"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, remove, update } from "firebase/database";
import { sendPasswordResetEmail } from "firebase/auth";
import {
  BookOpen,
  CreditCard,
  KeyRound,
  Pencil,
  Power,
  ShieldCheck,
  Trash2,
  UserX,
} from "lucide-react";
import { auth, db } from "@/lib/firebase";
import { friendlyError, readApiResponse } from "@/lib/errors";
import {
  formatDate,
  formatDateTime,
  studentSessionHistory,
} from "@/lib/attendance";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import EditUserModal from "@/components/EditUserModal";
import {
  Avatar,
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
  PresenceBadge,
  SectionCard,
  StatusBadge,
  Toast,
  useToast,
} from "@/components/ui";

const PATHS = {
  users: "/Users",
  departments: "/Departments",
  courses: "/Courses",
  enrollments: "/Enrollments",
  sessions: "/ClassSessions",
  attendance: "/Attendance",
};

const ROLE_BADGE = {
  systemAdmin: "badge-cyan",
  hod: "badge-green",
  lecturer: "badge-yellow",
  student: "badge-gray",
};

const ROLE_LABEL = {
  systemAdmin: "System Administrator",
  hod: "Head of Department",
  lecturer: "Lecturer",
  student: "Student",
};

const NAV_ID = { hod: "hods", lecturer: "lecturers", student: "students" };

export default function AdminUserDetailPage({ params }) {
  const { uid } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("systemAdmin");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [confirm, setConfirm] = useState(null);
  const [editing, setEditing] = useState(false);
  const [openCourse, setOpenCourse] = useState(null);
  const [busy, setBusy] = useState(false);

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading account..." color="var(--yellow-dark)" />;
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
  const departments = data.departments || {};
  const courses = data.courses || {};
  const enrollments = data.enrollments || {};
  const sessions = data.sessions || {};
  const attendance = data.attendance || {};

  const user = users[uid];
  const backLabel =
    user?.role === "hod"
      ? "Back to HODs"
      : user?.role === "lecturer"
        ? "Back to Lecturers"
        : "Back to Students";
  const backHref = `/dashboard/admin?panel=${NAV_ID[user?.role] || "students"}`;

  /* ── Actions ───────────────────────────────────────────── */

  const resetPassword = async () => {
    try {
      await sendPasswordResetEmail(auth, user.email);
      showToast(`Password reset email sent to ${user.email}.`);
    } catch (err) {
      showToast(friendlyError(err, "Could not send the reset email."), "error");
    }
  };

  const toggleActive = () => {
    const nowActive = user.active !== false;
    setConfirm({
      title: nowActive ? "Deactivate account" : "Activate account",
      danger: nowActive,
      confirmLabel: nowActive ? "Deactivate" : "Activate",
      message: nowActive
        ? `${user.name} will be signed out and blocked from logging in until the account is reactivated.`
        : `${user.name} will be able to sign in again.`,
      onConfirm: async () => {
        try {
          await update(ref(db, `/Users/${uid}`), { active: !nowActive });
          showToast(`Account ${nowActive ? "deactivated" : "activated"}.`);
        } catch (err) {
          showToast(
            friendlyError(err, "Could not change the account status."),
            "error",
          );
        }
      },
    });
  };

  const deleteAccount = () => {
    setConfirm({
      title: "Delete account permanently",
      danger: true,
      confirmLabel: "Delete permanently",
      message: `This removes ${user.name}'s sign-in account, profile and every course enrollment. This cannot be undone.`,
      onConfirm: async () => {
        setBusy(true);
        try {
          const idToken = await auth.currentUser.getIdToken();
          const res = await fetch("/api/delete-user", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ uid }),
          });
          await readApiResponse(res, "Could not delete the account.");
          showToast(`Account for "${user.name}" deleted.`);
          router.push(backHref);
        } catch (err) {
          showToast(friendlyError(err, "Could not delete the account."), "error");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const unenroll = (courseId, courseName) => {
    setConfirm({
      title: "Remove enrollment",
      danger: true,
      confirmLabel: "Remove",
      message: `Remove ${user.name} from "${courseName}"? Their attendance records for this course stay in the session history but they will no longer be counted.`,
      onConfirm: async () => {
        try {
          await remove(ref(db, `/Enrollments/${courseId}/${user.studentId}`));
          showToast(`Removed from ${courseName}.`);
        } catch (err) {
          showToast(
            friendlyError(err, "Could not remove the enrollment."),
            "error",
          );
        }
      },
    });
  };

  /* ── Derived ───────────────────────────────────────────── */

  const isStudent = user?.role === "student";
  const studentCourses = isStudent
    ? Object.entries(courses)
        .filter(([id]) => enrollments[id]?.[user.studentId])
        .map(([id, course]) => ({
          id,
          course,
          enroll: enrollments[id][user.studentId],
        }))
    : [];

  const taughtCourses =
    user?.role === "lecturer"
      ? Object.entries(courses).filter(([, c]) => c.assignedLecturer === uid)
      : [];

  const deptCourses =
    user?.role === "hod"
      ? Object.entries(courses).filter(([, c]) => c.department === user.department)
      : [];

  const actions = user ? (
    <>
      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
        <Pencil size={13} /> Edit
      </button>
      <button className="btn btn-ghost btn-sm" onClick={resetPassword}>
        <KeyRound size={13} /> Reset Password
      </button>
      <button className="btn btn-ghost btn-sm" onClick={toggleActive}>
        <Power size={13} /> {user.active !== false ? "Deactivate" : "Activate"}
      </button>
      <button
        className="btn btn-danger btn-sm"
        onClick={deleteAccount}
        disabled={busy}
      >
        <Trash2 size={13} /> Delete
      </button>
    </>
  ) : null;

  return (
    <DashboardShell
      role="systemAdmin"
      user={guard.user}
      activeId={NAV_ID[user?.role] || "students"}
      title={user?.name || "Account"}
      subtitle={user ? ROLE_LABEL[user.role] || user.role : "User profile"}
      actions={actions}
    >
      <BackLink label={backLabel} onClick={() => router.push(backHref)} />
      <ErrorBanner message={error} onDismiss={clearError} />

      {!user ? (
        loading ? (
          <div className="card">
            <EmptyState
              Icon={UserX}
              title="Loading account..."
              message="Fetching this user's record from the database."
            />
          </div>
        ) : (
          <div className="card">
            <EmptyState
              Icon={UserX}
              tone="danger"
              title="Account not found"
              message="This account no longer exists — it may have been deleted."
              action={
                <button
                  className="btn btn-primary"
                  onClick={() => router.push(backHref)}
                >
                  {backLabel}
                </button>
              }
            />
          </div>
        )
      ) : (
        <>
          {/* ── Identity card ── */}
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
                name={user.name}
                size={64}
                from="var(--yellow)"
                to="var(--yellow-dark)"
                textColor="#1a1a00"
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 800,
                    fontSize: 21,
                  }}
                >
                  {user.name}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {user.email}
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                  <span className={`badge ${ROLE_BADGE[user.role] || "badge-gray"}`}>
                    {ROLE_LABEL[user.role] || user.role}
                  </span>
                  <span
                    className={`badge ${user.active !== false ? "badge-green" : "badge-red"}`}
                  >
                    {user.active !== false ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>
            </div>

            <FieldGrid columns={3}>
              <Field
                label="Department"
                value={departments[user.department]?.name || user.department || "—"}
              />
              {isStudent ? (
                <>
                  <Field
                    label="Student ID"
                    value={user.studentId || "Not assigned"}
                    accent="cyan"
                    mono
                  />
                  <Field
                    label="RFID Card UID"
                    value={user.rfidUid || "Not assigned"}
                    accent="green"
                    mono
                  />
                  <Field label="Year of Study" value={`Year ${user.year || "1"}`} />
                </>
              ) : (
                <Field label="Staff ID" value={user.staffId || "—"} mono />
              )}
              <Field label="Phone" value={user.phone || "—"} />
              <Field label="Created" value={formatDateTime(user.createdAt)} />
              <Field label="Created By" value={user.createdBy || "—"} />
              <Field label="Firebase UID" value={uid} mono span />
            </FieldGrid>

            {isStudent && !user.rfidUid && (
              <div
                className="alert alert-warning"
                style={{ marginTop: 18, alignItems: "center" }}
              >
                <CreditCard size={16} style={{ flexShrink: 0 }} />
                No RFID card is assigned, so this student cannot be marked present
                by the reader. Use <strong>Edit</strong> to add the card UID.
              </div>
            )}
          </div>

          {/* ── Student: enrolled courses ── */}
          {isStudent && (
            <SectionCard
              title={`Enrolled Courses (${studentCourses.length})`}
              subtitle="Attendance and exam eligibility per course"
              padded={false}
            >
              {studentCourses.length === 0 ? (
                <EmptyState
                  Icon={BookOpen}
                  title="No enrollments"
                  message="This student has not joined any course yet."
                />
              ) : (
                <div className="table-responsive">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Course</th>
                        <th>Lecturer</th>
                        <th style={{ minWidth: 160 }}>Attendance</th>
                        <th>Sessions</th>
                        <th>Eligibility</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {studentCourses.map(({ id, course, enroll }) => (
                        <tr key={id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>
                              {course.courseName}
                            </div>
                            <div
                              style={{ fontSize: 11, color: "var(--text-muted)" }}
                            >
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
                            {enroll.attendedClasses || 0} /{" "}
                            {enroll.totalPlannedClasses || "—"}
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
                            <div className="row-actions">
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() =>
                                  setOpenCourse(openCourse === id ? null : id)
                                }
                              >
                                {openCourse === id ? "Hide" : "Sessions"}
                              </button>
                              <button
                                className="btn btn-danger btn-sm"
                                onClick={() => unenroll(id, course.courseName)}
                              >
                                Unenroll
                              </button>
                            </div>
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
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.6px",
                      color: "var(--text-muted)",
                      marginBottom: 10,
                    }}
                  >
                    Session history — {courses[openCourse]?.courseName}
                  </div>
                  {(() => {
                    const history = studentSessionHistory(
                      openCourse,
                      user.studentId,
                      sessions,
                      attendance,
                    );
                    if (history.length === 0) {
                      return (
                        <div
                          style={{ fontSize: 13, color: "var(--text-muted)" }}
                        >
                          No sessions have been held for this course yet.
                        </div>
                      );
                    }
                    return (
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                          maxHeight: 260,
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
                              padding: "8px 12px",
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
                    );
                  })()}
                </div>
              )}
            </SectionCard>
          )}

          {/* ── Lecturer: assigned courses ── */}
          {user.role === "lecturer" && (
            <SectionCard
              title={`Assigned Courses (${taughtCourses.length})`}
              subtitle="Courses this lecturer is responsible for"
              padded={false}
            >
              {taughtCourses.length === 0 ? (
                <EmptyState
                  Icon={BookOpen}
                  title="No courses assigned"
                  message="The Head of Department assigns courses to lecturers."
                />
              ) : (
                <div className="table-responsive">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Course</th>
                        <th>Days</th>
                        <th>Period</th>
                        <th>Enrolled</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {taughtCourses.map(([id, c]) => (
                        <tr key={id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{c.courseName}</div>
                            <div
                              style={{ fontSize: 11, color: "var(--text-muted)" }}
                            >
                              {c.courseCode || "—"}
                            </div>
                          </td>
                          <td style={{ fontSize: 13 }}>
                            {(c.days || []).map((d) => d.slice(0, 3)).join(", ") ||
                              "—"}
                          </td>
                          <td style={{ fontSize: 13 }}>
                            {formatDate(c.startDate)} → {formatDate(c.endDate)}
                          </td>
                          <td>{Object.keys(enrollments[id] || {}).length}</td>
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
          )}

          {/* ── HOD: department scope ── */}
          {user.role === "hod" && (
            <SectionCard
              title={`Department Courses (${deptCourses.length})`}
              subtitle={`Courses in ${
                departments[user.department]?.name || user.department || "—"
              }`}
              padded={false}
            >
              {deptCourses.length === 0 ? (
                <EmptyState
                  Icon={BookOpen}
                  title="No courses yet"
                  message="This HOD has not created any course."
                />
              ) : (
                <div className="table-responsive">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Course</th>
                        <th>Lecturer</th>
                        <th>Enrolled</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deptCourses.map(([id, c]) => (
                        <tr key={id}>
                          <td style={{ fontWeight: 600 }}>{c.courseName}</td>
                          <td style={{ fontSize: 13, color: "var(--text-muted)" }}>
                            {c.assignedLecturerName || "—"}
                          </td>
                          <td>{Object.keys(enrollments[id] || {}).length}</td>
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
          )}

          {/* ── Security ── */}
          <SectionCard
            title="Account Security"
            subtitle="Sign-in controls for this account"
          >
            <div
              style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  color: "var(--text-muted)",
                  flex: 1,
                  minWidth: 220,
                }}
              >
                <ShieldCheck size={16} />
                Password changes are always done by the user through an emailed
                reset link — passwords are never visible to administrators.
              </div>
              <button className="btn btn-ghost" onClick={resetPassword}>
                <KeyRound size={14} /> Send reset email
              </button>
            </div>
          </SectionCard>
        </>
      )}

      {editing && user && (
        <EditUserModal
          user={{ uid, ...user }}
          users={users}
          departments={departments}
          enrollments={enrollments}
          onClose={() => setEditing(false)}
          onSaved={(msg) => showToast(msg)}
        />
      )}

      <ConfirmDialog dialog={confirm} onClose={() => setConfirm(null)} />
      <Toast toast={toast} />
    </DashboardShell>
  );
}
