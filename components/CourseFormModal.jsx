"use client";

import { useState } from "react";
import { push, ref, set, update } from "firebase/database";
import { RefreshCw } from "lucide-react";
import { db } from "@/lib/firebase";
import { AppError, friendlyError } from "@/lib/errors";
import { DAYS, calcTotalPlanned } from "@/lib/attendance";
import { Modal } from "@/components/ui";

export const genEnrollmentKey = () =>
  Math.random().toString(36).substring(2, 9).toUpperCase();

/**
 * Creates or edits a course. Used by the HOD dashboard and by the HOD course
 * detail page so both always validate the same way.
 */
export default function CourseFormModal({
  mode = "create",
  courseId,
  course,
  courses = {},
  lecturers = {},
  rooms = {},
  currentUser,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState({
    courseName: course?.courseName || "",
    courseCode: course?.courseCode || "",
    assignedLecturer: course?.assignedLecturer || "",
    startDate: course?.startDate || "",
    endDate: course?.endDate || "",
    startTime: course?.startTime || "",
    endTime: course?.endTime || "",
    roomId: course?.roomId || "",
    enrollmentKey: course?.enrollmentKey || genEnrollmentKey(),
  });
  const [selectedDays, setSelectedDays] = useState(course?.days || []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setF = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const toggleDay = (day) =>
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );

  const plannedSessions =
    form.startDate && form.endDate && selectedDays.length
      ? calcTotalPlanned(form.startDate, form.endDate, selectedDays)
      : null;

  const handleSubmit = async () => {
    setError("");
    setSaving(true);
    try {
      if (!form.courseName.trim()) throw new AppError("Course name is required.");
      if (!form.assignedLecturer)
        throw new AppError("Please assign a lecturer to this course.");
      if (!form.startDate || !form.endDate)
        throw new AppError("Start and end dates are required.");
      if (form.endDate < form.startDate)
        throw new AppError("The end date must be on or after the start date.");
      if (!form.startTime || !form.endTime)
        throw new AppError("Start and end times are required.");
      if (form.endTime <= form.startTime)
        throw new AppError("The end time must be after the start time.");
      if (selectedDays.length === 0)
        throw new AppError("Select at least one class day.");

      const key = form.enrollmentKey.trim().toUpperCase();
      if (!key) throw new AppError("An enrollment key is required.");

      const clash = Object.entries(courses).find(
        ([id, c]) => id !== courseId && c.enrollmentKey === key,
      );
      if (clash) {
        throw new AppError(
          `Enrollment key "${key}" is already used by "${clash[1].courseName}". Regenerate it.`,
        );
      }

      // A course whose class days changed must not keep a stale planned total.
      const totalPlanned = calcTotalPlanned(
        form.startDate,
        form.endDate,
        selectedDays,
      );

      const payload = {
        courseName: form.courseName.trim(),
        courseCode: form.courseCode.trim(),
        assignedLecturer: form.assignedLecturer,
        assignedLecturerName: lecturers[form.assignedLecturer]?.name || "",
        startDate: form.startDate,
        endDate: form.endDate,
        startTime: form.startTime,
        endTime: form.endTime,
        days: selectedDays,
        roomId: form.roomId || "",
        enrollmentKey: key,
        totalPlannedClasses: totalPlanned,
      };

      if (mode === "create") {
        const courseRef = push(ref(db, "/Courses"));
        await set(courseRef, {
          ...payload,
          department: currentUser.department,
          hodId: currentUser.uid,
          hodName: currentUser.name,
          status: "pending",
          classToday: false,
          classTodayDate: "",
          activeSessionId: "",
          createdAt: Date.now(),
        });
        onSaved?.(`Course "${payload.courseName}" created.`);
      } else {
        await update(ref(db, `/Courses/${courseId}`), payload);
        onSaved?.(`Course "${payload.courseName}" updated.`);
      }

      onClose();
    } catch (err) {
      setError(friendlyError(err, "Could not save the course."));
    } finally {
      setSaving(false);
    }
  };

  const lecturerList = Object.entries(lecturers);
  const roomList = Object.entries(rooms);

  return (
    <Modal
      title={mode === "create" ? "Create New Course" : "Edit Course"}
      subtitle={
        mode === "create"
          ? "Students join with the enrollment key; the lecturer runs the sessions."
          : "Changes apply immediately to reports and eligibility calculations."
      }
      onClose={onClose}
      maxWidth={620}
    >
      {error && (
        <div className="alert alert-error" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      <div className="field-grid field-grid-2">
        <div style={{ gridColumn: "1/-1" }}>
          <label className="form-label">Course Name *</label>
          <input
            className="form-input"
            placeholder="e.g. Introduction to Programming"
            value={form.courseName}
            onChange={(e) => setF("courseName", e.target.value)}
          />
        </div>

        <div>
          <label className="form-label">Course Code</label>
          <input
            className="form-input"
            placeholder="e.g. CS101"
            value={form.courseCode}
            onChange={(e) => setF("courseCode", e.target.value)}
          />
        </div>

        <div>
          <label className="form-label">Assign Lecturer *</label>
          <select
            className="form-select"
            value={form.assignedLecturer}
            onChange={(e) => setF("assignedLecturer", e.target.value)}
          >
            <option value="">Select Lecturer</option>
            {lecturerList.map(([id, l]) => (
              <option key={id} value={id}>
                {l.name}
              </option>
            ))}
          </select>
          {lecturerList.length === 0 && (
            <div style={{ fontSize: 11, color: "var(--danger)", marginTop: 5 }}>
              No lecturers in your department yet — ask the system administrator
              to create one.
            </div>
          )}
        </div>

        <div>
          <label className="form-label">Start Date *</label>
          <input
            className="form-input"
            type="date"
            value={form.startDate}
            onChange={(e) => setF("startDate", e.target.value)}
          />
        </div>

        <div>
          <label className="form-label">End Date *</label>
          <input
            className="form-input"
            type="date"
            min={form.startDate || undefined}
            value={form.endDate}
            onChange={(e) => setF("endDate", e.target.value)}
          />
        </div>

        <div>
          <label className="form-label">Start Time *</label>
          <input
            className="form-input"
            type="time"
            value={form.startTime}
            onChange={(e) => setF("startTime", e.target.value)}
          />
        </div>

        <div>
          <label className="form-label">End Time *</label>
          <input
            className="form-input"
            type="time"
            value={form.endTime}
            onChange={(e) => setF("endTime", e.target.value)}
          />
        </div>

        <div style={{ gridColumn: "1/-1" }}>
          <label className="form-label">Room / Classroom</label>
          <select
            className="form-select"
            value={form.roomId}
            onChange={(e) => setF("roomId", e.target.value)}
          >
            <option value="">Not assigned</option>
            {roomList.map(([id, r]) => (
              <option key={id} value={id}>
                {r.name}
                {r.building ? ` — ${r.building}` : ""}
                {r.capacity ? ` (${r.capacity} seats)` : ""}
              </option>
            ))}
          </select>
        </div>

        <div style={{ gridColumn: "1/-1" }}>
          <label className="form-label">Class Days *</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {DAYS.map((day) => {
              const on = selectedDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 99,
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: "pointer",
                    border: `1.5px solid ${on ? "var(--green)" : "var(--border)"}`,
                    background: on ? "var(--green-bg)" : "transparent",
                    color: on ? "var(--green-dark)" : "var(--text-muted)",
                    transition: "all 0.15s",
                  }}
                >
                  {day.slice(0, 3)}
                </button>
              );
            })}
          </div>
          {plannedSessions && (
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8 }}>
              This schedule plans <strong>{plannedSessions}</strong> session
              {plannedSessions !== 1 ? "s" : ""}. A student needs{" "}
              <strong>{Math.ceil(plannedSessions / 2)}</strong> of them to stay
              exam-eligible.
            </div>
          )}
        </div>

        <div style={{ gridColumn: "1/-1" }}>
          <label className="form-label">Enrollment Key</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="form-input"
              value={form.enrollmentKey}
              readOnly
              style={{
                fontFamily: "monospace",
                fontWeight: 700,
                letterSpacing: 2,
                color: "var(--green-dark)",
                background: "var(--green-bg)",
              }}
            />
            <button
              type="button"
              className="btn btn-ghost"
              style={{ flexShrink: 0, gap: 6 }}
              onClick={() => setF("enrollmentKey", genEnrollmentKey())}
            >
              <RefreshCw size={13} /> Regenerate
            </button>
          </div>
          {mode === "edit" && (
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 5 }}>
              Regenerating invalidates the old key — students who have not joined
              yet will need the new one.
            </div>
          )}
        </div>
      </div>

      <div style={{ display: "flex", gap: 4, marginTop: 24, marginBottom: 20 }}>
        <div style={{ height: 3, flex: 1, borderRadius: 99, background: "var(--yellow)" }} />
        <div style={{ height: 3, flex: 1, borderRadius: 99, background: "var(--green)" }} />
        <div style={{ height: 3, flex: 1, borderRadius: 99, background: "var(--cyan)" }} />
      </div>

      <div style={{ display: "flex", gap: 12 }}>
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 2 }}
          onClick={handleSubmit}
          disabled={saving}
        >
          {saving ? (
            <>
              <span className="spinner" /> Saving...
            </>
          ) : mode === "create" ? (
            "Create Course →"
          ) : (
            "Save Changes"
          )}
        </button>
      </div>
    </Modal>
  );
}
