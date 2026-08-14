"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, remove, update } from "firebase/database";
import {
  Building2,
  BookOpen,
  DoorOpen,
  GraduationCap,
  Pencil,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { db } from "@/lib/firebase";
import { AppError, friendlyError } from "@/lib/errors";
import { courseStats, formatDate, formatDateTime } from "@/lib/attendance";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import {
  BackLink,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  ErrorScreen,
  Field,
  FieldGrid,
  LoadingScreen,
  Modal,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  Toast,
  useToast,
} from "@/components/ui";

const PATHS = {
  users: "/Users",
  departments: "/Departments",
  courses: "/Courses",
  rooms: "/Rooms",
  enrollments: "/Enrollments",
};

const BACK = "/dashboard/admin?panel=departments";

export default function DepartmentDetailPage({ params }) {
  const { code } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("systemAdmin");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [confirm, setConfirm] = useState(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading department..." color="var(--yellow-dark)" />;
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
  const department = (data.departments || {})[code];
  const courses = data.courses || {};
  const rooms = data.rooms || {};
  const enrollments = data.enrollments || {};

  const members = Object.entries(users).filter(([, u]) => u.department === code);
  const hods = members.filter(([, u]) => u.role === "hod");
  const lecturers = members.filter(([, u]) => u.role === "lecturer");
  const students = members.filter(([, u]) => u.role === "student");
  const deptCourses = Object.entries(courses).filter(
    ([, c]) => c.department === code,
  );
  const deptRooms = Object.entries(rooms).filter(
    ([, r]) => r.department === code,
  );

  const openEdit = () => {
    setName(department?.name || "");
    setFormError("");
    setEditing(true);
  };

  const saveName = async () => {
    setFormError("");
    setSaving(true);
    try {
      if (!name.trim()) throw new AppError("Department name is required.");
      await update(ref(db, `/Departments/${code}`), { name: name.trim() });
      showToast("Department updated.");
      setEditing(false);
    } catch (err) {
      setFormError(friendlyError(err, "Could not update the department."));
    } finally {
      setSaving(false);
    }
  };

  const deleteDepartment = () => {
    const blockers = [];
    if (members.length)
      blockers.push(`${members.length} user${members.length !== 1 ? "s" : ""}`);
    if (deptCourses.length)
      blockers.push(
        `${deptCourses.length} course${deptCourses.length !== 1 ? "s" : ""}`,
      );
    if (deptRooms.length)
      blockers.push(`${deptRooms.length} room${deptRooms.length !== 1 ? "s" : ""}`);

    if (blockers.length) {
      showToast(
        `Cannot delete "${department.name}" — it still has ${blockers.join(
          ", ",
        )}. Move or remove them first.`,
        "error",
      );
      return;
    }

    setConfirm({
      title: "Delete department",
      danger: true,
      confirmLabel: "Delete",
      message: `Delete "${department.name}" (${code})? This cannot be undone.`,
      onConfirm: async () => {
        try {
          await remove(ref(db, `/Departments/${code}`));
          showToast("Department deleted.");
          router.push(BACK);
        } catch (err) {
          showToast(
            friendlyError(err, "Could not delete the department."),
            "error",
          );
        }
      },
    });
  };

  const actions = department ? (
    <>
      <button className="btn btn-ghost btn-sm" onClick={openEdit}>
        <Pencil size={13} /> Edit
      </button>
      <button className="btn btn-danger btn-sm" onClick={deleteDepartment}>
        <Trash2 size={13} /> Delete
      </button>
    </>
  ) : null;

  return (
    <DashboardShell
      role="systemAdmin"
      user={guard.user}
      activeId="departments"
      title={department?.name || "Department"}
      subtitle={department ? `Department code ${code}` : "Department detail"}
      actions={actions}
    >
      <BackLink label="Back to Departments" onClick={() => router.push(BACK)} />
      <ErrorBanner message={error} onDismiss={clearError} />

      {!department ? (
        <div className="card">
          <EmptyState
            Icon={Building2}
            tone={loading ? "cyan" : "danger"}
            title={loading ? "Loading department..." : "Department not found"}
            message={
              loading
                ? "Fetching this department from the database."
                : `No department with the code "${code}" exists.`
            }
            action={
              !loading && (
                <button
                  className="btn btn-primary"
                  onClick={() => router.push(BACK)}
                >
                  Back to Departments
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          <StatGrid columns={4}>
            <StatCard
              label="Courses"
              value={deptCourses.length}
              Icon={BookOpen}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label="Lecturers"
              value={lecturers.length}
              Icon={UserCheck}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Students"
              value={students.length}
              Icon={GraduationCap}
              color="var(--yellow-dark)"
              bg="var(--yellow-bg)"
            />
            <StatCard
              label="Rooms"
              value={deptRooms.length}
              Icon={DoorOpen}
              color="var(--green)"
              bg="var(--green-bg)"
            />
          </StatGrid>

          <div className="card" style={{ padding: 22, marginBottom: 20 }}>
            <FieldGrid columns={3}>
              <Field label="Department Name" value={department.name} />
              <Field label="Department Code" value={code} accent="cyan" mono />
              <Field
                label="Head of Department"
                value={
                  hods.length
                    ? hods.map(([, u]) => u.name).join(", ")
                    : "Not assigned"
                }
              />
              <Field label="Created" value={formatDateTime(department.createdAt)} />
              <Field label="Total Members" value={members.length} />
              <Field
                label="Students Without RFID"
                value={students.filter(([, u]) => !u.rfidUid).length}
              />
            </FieldGrid>

            {hods.length === 0 && (
              <div className="alert alert-warning" style={{ marginTop: 18 }}>
                <Users size={16} style={{ flexShrink: 0 }} />
                No Head of Department is assigned. Create an HOD account with
                this department so courses can be managed.
              </div>
            )}
          </div>

          {/* Courses */}
          <SectionCard
            title={`Courses (${deptCourses.length})`}
            subtitle="Every course registered under this department"
            padded={false}
          >
            {deptCourses.length === 0 ? (
              <EmptyState
                Icon={BookOpen}
                title="No courses"
                message="The Head of Department creates courses for this department."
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
                      <th>Avg Attendance</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deptCourses.map(([id, c]) => {
                      const stats = courseStats(id, enrollments);
                      return (
                        <tr key={id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{c.courseName}</div>
                            <div
                              style={{ fontSize: 11, color: "var(--text-muted)" }}
                            >
                              {c.courseCode || "—"}
                            </div>
                          </td>
                          <td style={{ fontSize: 13, color: "var(--text-muted)" }}>
                            {c.assignedLecturerName || "—"}
                          </td>
                          <td style={{ fontSize: 13 }}>
                            {formatDate(c.startDate)} → {formatDate(c.endDate)}
                          </td>
                          <td>{stats.enrolled}</td>
                          <td>{stats.enrolled ? `${stats.avgPct}%` : "—"}</td>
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

          {/* People */}
          <SectionCard
            title={`Staff & Students (${members.length})`}
            subtitle="Click a person to open their full profile"
            padded={false}
          >
            {members.length === 0 ? (
              <EmptyState
                Icon={Users}
                title="No members"
                message="No accounts are assigned to this department yet."
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Role</th>
                      <th>Email</th>
                      <th>ID</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map(([uid, u]) => (
                      <tr
                        key={uid}
                        className="row-link"
                        onClick={() =>
                          router.push(`/dashboard/admin/users/${uid}`)
                        }
                      >
                        <td style={{ fontWeight: 600 }}>{u.name}</td>
                        <td>
                          <span className="badge badge-gray">{u.role}</span>
                        </td>
                        <td style={{ fontSize: 13, color: "var(--text-muted)" }}>
                          {u.email}
                        </td>
                        <td
                          style={{ fontSize: 12, fontFamily: "monospace" }}
                        >
                          {u.studentId || u.staffId || "—"}
                        </td>
                        <td>
                          <span
                            className={`badge ${u.active !== false ? "badge-green" : "badge-red"}`}
                          >
                            {u.active !== false ? "Active" : "Inactive"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* Rooms */}
          <SectionCard
            title={`Rooms (${deptRooms.length})`}
            subtitle="Physical rooms an RFID reader can be assigned to"
            padded={false}
          >
            {deptRooms.length === 0 ? (
              <EmptyState
                Icon={DoorOpen}
                title="No rooms"
                message="Add rooms from the Rooms panel so readers can be assigned."
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Room ID</th>
                      <th>Name</th>
                      <th>Building</th>
                      <th>Floor</th>
                      <th>Capacity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deptRooms.map(([id, r]) => (
                      <tr
                        key={id}
                        className="row-link"
                        onClick={() =>
                          router.push(`/dashboard/admin/rooms/${id}`)
                        }
                      >
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                          {id}
                        </td>
                        <td style={{ fontWeight: 600 }}>{r.name}</td>
                        <td>{r.building || "—"}</td>
                        <td>{r.floor || "—"}</td>
                        <td>{r.capacity || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      )}

      {editing && (
        <Modal
          title="Edit Department"
          subtitle={`Code ${code} cannot be changed — it keys every user and course record.`}
          onClose={() => setEditing(false)}
          maxWidth={440}
        >
          {formError && (
            <div className="alert alert-error" style={{ marginBottom: 16 }}>
              {formError}
            </div>
          )}
          <label className="form-label">Department Name *</label>
          <input
            className="form-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveName()}
            autoFocus
          />
          <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
            <button
              className="btn btn-ghost"
              style={{ flex: 1 }}
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 2 }}
              onClick={saveName}
              disabled={saving}
            >
              {saving ? (
                <>
                  <span className="spinner" /> Saving...
                </>
              ) : (
                "Save Changes"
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
