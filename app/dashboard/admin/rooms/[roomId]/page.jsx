"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, remove, update } from "firebase/database";
import { BookOpen, DoorOpen, Pencil, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { AppError, friendlyError } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/attendance";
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
  StatusBadge,
  Toast,
  useToast,
} from "@/components/ui";

const PATHS = {
  departments: "/Departments",
  rooms: "/Rooms",
  courses: "/Courses",
  enrollments: "/Enrollments",
};

const BACK = "/dashboard/admin?panel=rooms";

export default function RoomDetailPage({ params }) {
  const { roomId } = use(params);
  const router = useRouter();
  const guard = useRoleGuard("systemAdmin");
  const { data, loading, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [confirm, setConfirm] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  if (guard.status === "loading") {
    return <LoadingScreen message="Loading room..." color="var(--yellow-dark)" />;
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

  const departments = data.departments || {};
  const room = (data.rooms || {})[roomId];
  const courses = data.courses || {};
  const enrollments = data.enrollments || {};

  const roomCourses = Object.entries(courses).filter(
    ([, c]) => c.roomId === roomId,
  );

  const setF = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const openEdit = () => {
    setForm({
      name: room?.name || "",
      building: room?.building || "",
      floor: room?.floor || "",
      capacity: room?.capacity ? String(room.capacity) : "",
      department: room?.department || "",
    });
    setFormError("");
    setEditing(true);
  };

  const saveRoom = async () => {
    setFormError("");
    setSaving(true);
    try {
      if (!form.name?.trim()) throw new AppError("Room name is required.");
      const capacity = form.capacity ? parseInt(form.capacity, 10) : 0;
      if (form.capacity && (isNaN(capacity) || capacity < 0)) {
        throw new AppError("Capacity must be a positive number.");
      }

      await update(ref(db, `/Rooms/${roomId}`), {
        name: form.name.trim(),
        building: form.building?.trim() || "",
        floor: form.floor?.trim() || "",
        capacity,
        department: form.department || "",
      });
      showToast("Room updated.");
      setEditing(false);
    } catch (err) {
      setFormError(friendlyError(err, "Could not update the room."));
    } finally {
      setSaving(false);
    }
  };

  const deleteRoom = () => {
    if (roomCourses.length) {
      showToast(
        `Cannot delete "${room.name}" — ${roomCourses.length} course${
          roomCourses.length !== 1 ? "s are" : " is"
        } scheduled here. Reassign them first.`,
        "error",
      );
      return;
    }
    setConfirm({
      title: "Delete room",
      danger: true,
      confirmLabel: "Delete",
      message: `Delete "${room.name}" (${roomId})? This cannot be undone.`,
      onConfirm: async () => {
        try {
          await remove(ref(db, `/Rooms/${roomId}`));
          showToast("Room deleted.");
          router.push(BACK);
        } catch (err) {
          showToast(friendlyError(err, "Could not delete the room."), "error");
        }
      },
    });
  };

  const actions = room ? (
    <>
      <button className="btn btn-ghost btn-sm" onClick={openEdit}>
        <Pencil size={13} /> Edit
      </button>
      <button className="btn btn-danger btn-sm" onClick={deleteRoom}>
        <Trash2 size={13} /> Delete
      </button>
    </>
  ) : null;

  return (
    <DashboardShell
      role="systemAdmin"
      user={guard.user}
      activeId="rooms"
      title={room?.name || "Room"}
      subtitle={room ? `Room ID ${roomId}` : "Room detail"}
      actions={actions}
    >
      <BackLink label="Back to Rooms" onClick={() => router.push(BACK)} />
      <ErrorBanner message={error} onDismiss={clearError} />

      {!room ? (
        <div className="card">
          <EmptyState
            Icon={DoorOpen}
            tone={loading ? "cyan" : "danger"}
            title={loading ? "Loading room..." : "Room not found"}
            message={
              loading
                ? "Fetching this room from the database."
                : `No room with the ID "${roomId}" exists.`
            }
            action={
              !loading && (
                <button className="btn btn-primary" onClick={() => router.push(BACK)}>
                  Back to Rooms
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="card" style={{ padding: 22, marginBottom: 20 }}>
            <FieldGrid columns={3}>
              <Field label="Room Name" value={room.name} />
              <Field label="Room ID" value={roomId} accent="green" mono />
              <Field
                label="Department"
                value={departments[room.department]?.name || room.department || "—"}
              />
              <Field label="Building" value={room.building || "—"} />
              <Field label="Floor" value={room.floor || "—"} />
              <Field
                label="Capacity"
                value={room.capacity ? `${room.capacity} seats` : "—"}
              />
              <Field label="Created" value={formatDateTime(room.createdAt)} span />
            </FieldGrid>

            {room.capacity > 0 && roomCourses.length > 0 && (
              <div style={{ marginTop: 18 }}>
                {roomCourses
                  .filter(
                    ([id]) =>
                      Object.keys(enrollments[id] || {}).length > room.capacity,
                  )
                  .map(([id, c]) => (
                    <div
                      key={id}
                      className="alert alert-warning"
                      style={{ marginBottom: 8 }}
                    >
                      <DoorOpen size={16} style={{ flexShrink: 0 }} />
                      <span>
                        <strong>{c.courseName}</strong> has{" "}
                        {Object.keys(enrollments[id] || {}).length} enrolled
                        students but this room seats {room.capacity}.
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <SectionCard
            title={`Scheduled Courses (${roomCourses.length})`}
            subtitle="Courses that use this room for their sessions"
            padded={false}
          >
            {roomCourses.length === 0 ? (
              <EmptyState
                Icon={BookOpen}
                title="No courses scheduled here"
                message="A Head of Department can assign this room when creating or editing a course."
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Lecturer</th>
                      <th>Days</th>
                      <th>Time</th>
                      <th>Period</th>
                      <th>Enrolled</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roomCourses.map(([id, c]) => (
                      <tr key={id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{c.courseName}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {c.courseCode || "—"}
                          </div>
                        </td>
                        <td style={{ fontSize: 13, color: "var(--text-muted)" }}>
                          {c.assignedLecturerName || "—"}
                        </td>
                        <td style={{ fontSize: 13 }}>
                          {(c.days || []).map((d) => d.slice(0, 3)).join(", ") ||
                            "—"}
                        </td>
                        <td style={{ fontSize: 13 }}>
                          {c.startTime} – {c.endTime}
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
        </>
      )}

      {editing && (
        <Modal
          title="Edit Room"
          subtitle={`Room ID ${roomId} cannot be changed — courses reference it.`}
          onClose={() => setEditing(false)}
          maxWidth={520}
        >
          {formError && (
            <div className="alert alert-error" style={{ marginBottom: 16 }}>
              {formError}
            </div>
          )}
          <div className="field-grid field-grid-2">
            <div style={{ gridColumn: "1/-1" }}>
              <label className="form-label">Room Name *</label>
              <input
                className="form-input"
                value={form.name || ""}
                onChange={(e) => setF("name", e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Department</label>
              <select
                className="form-select"
                value={form.department || ""}
                onChange={(e) => setF("department", e.target.value)}
              >
                <option value="">No department</option>
                {Object.entries(departments).map(([id, d]) => (
                  <option key={id} value={id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Capacity</label>
              <input
                className="form-input"
                type="number"
                min="0"
                value={form.capacity || ""}
                onChange={(e) => setF("capacity", e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Building</label>
              <input
                className="form-input"
                value={form.building || ""}
                onChange={(e) => setF("building", e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Floor</label>
              <input
                className="form-input"
                value={form.floor || ""}
                onChange={(e) => setF("floor", e.target.value)}
              />
            </div>
          </div>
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
              onClick={saveRoom}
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
