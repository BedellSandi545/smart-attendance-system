"use client";

import { useState } from "react";
import { ref, update } from "firebase/database";
import { db } from "@/lib/firebase";
import { AppError, friendlyError } from "@/lib/errors";
import { Modal } from "@/components/ui";

/**
 * Edits an existing HOD / lecturer / student record.
 *
 * The email is shown read-only: it is the Firebase Auth identifier and changing
 * it would require re-authenticating as that user.
 */
export default function EditUserModal({
  user,
  users = {},
  departments = {},
  enrollments = {},
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState({
    name: user.name || "",
    department: user.department || "",
    phone: user.phone || "",
    staffId: user.staffId || "",
    studentId: user.studentId || "",
    rfidUid: user.rfidUid || "",
    year: user.year || "1",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const setF = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const isStudent = user.role === "student";
  const isStaff = user.role === "hod" || user.role === "lecturer";

  // A student's school ID is the key used under /Enrollments, so it cannot be
  // rewritten once attendance records exist against it.
  const enrolledCourseCount = user.studentId
    ? Object.values(enrollments).filter((c) => c?.[user.studentId]).length
    : 0;
  const studentIdLocked = isStudent && enrolledCourseCount > 0;

  const handleSave = async () => {
    setError("");
    setSaving(true);
    try {
      if (!form.name.trim()) throw new AppError("Full name is required.");
      if (!form.department) throw new AppError("Please select a department.");

      const patch = {
        name: form.name.trim(),
        department: form.department,
        phone: form.phone.trim(),
      };

      if (isStaff) patch.staffId = form.staffId.trim();

      if (isStudent) {
        const studentId = form.studentId.trim().toUpperCase();
        if (!studentId) throw new AppError("Student ID is required.");

        const clash = Object.entries(users).find(
          ([uid, u]) =>
            uid !== user.uid && u.role === "student" && u.studentId === studentId,
        );
        if (clash) {
          throw new AppError(
            `Student ID "${studentId}" is already used by ${clash[1].name}.`,
          );
        }

        const rfidUid = form.rfidUid.trim().toUpperCase();
        if (rfidUid) {
          const rfidClash = Object.entries(users).find(
            ([uid, u]) => uid !== user.uid && u.rfidUid?.toUpperCase() === rfidUid,
          );
          if (rfidClash) {
            throw new AppError(
              `RFID card ${rfidUid} is already assigned to ${rfidClash[1].name}.`,
            );
          }
        }

        patch.studentId = studentIdLocked ? user.studentId : studentId;
        patch.rfidUid = rfidUid;
        patch.year = form.year;
      }

      await update(ref(db, `/Users/${user.uid}`), patch);
      onSaved?.(`Changes to ${patch.name}'s account were saved.`);
      onClose();
    } catch (err) {
      setError(friendlyError(err, "Could not save the changes."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Edit Account"
      subtitle={`Update the details for ${user.name || "this user"}`}
      onClose={onClose}
      maxWidth={560}
    >
      {error && (
        <div className="alert alert-error" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      <div className="field-grid field-grid-2">
        <div style={{ gridColumn: "1/-1" }}>
          <label className="form-label">Full Name *</label>
          <input
            className="form-input"
            value={form.name}
            onChange={(e) => setF("name", e.target.value)}
          />
        </div>

        <div style={{ gridColumn: "1/-1" }}>
          <label className="form-label">Email (cannot be changed)</label>
          <input className="form-input" value={user.email || ""} readOnly disabled />
        </div>

        <div>
          <label className="form-label">Department *</label>
          <select
            className="form-select"
            value={form.department}
            onChange={(e) => setF("department", e.target.value)}
          >
            <option value="">Select Department</option>
            {Object.entries(departments).map(([id, d]) => (
              <option key={id} value={id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label">Phone</label>
          <input
            className="form-input"
            placeholder="+250..."
            value={form.phone}
            onChange={(e) => setF("phone", e.target.value)}
          />
        </div>

        {isStaff && (
          <div>
            <label className="form-label">Staff ID</label>
            <input
              className="form-input"
              value={form.staffId}
              onChange={(e) => setF("staffId", e.target.value)}
            />
          </div>
        )}

        {isStudent && (
          <>
            <div>
              <label className="form-label">Student ID *</label>
              <input
                className="form-input"
                value={form.studentId}
                readOnly={studentIdLocked}
                disabled={studentIdLocked}
                onChange={(e) => setF("studentId", e.target.value)}
              />
              {studentIdLocked && (
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--text-muted)",
                    marginTop: 5,
                  }}
                >
                  Locked — this ID keys {enrolledCourseCount} enrollment
                  {enrolledCourseCount !== 1 ? "s" : ""} and their attendance
                  records.
                </div>
              )}
            </div>

            <div>
              <label className="form-label">Year of Study</label>
              <select
                className="form-select"
                value={form.year}
                onChange={(e) => setF("year", e.target.value)}
              >
                {["1", "2", "3", "4"].map((y) => (
                  <option key={y} value={y}>
                    Year {y}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ gridColumn: "1/-1" }}>
              <label className="form-label">RFID Card UID</label>
              <input
                className="form-input"
                placeholder="e.g. A3F20B1C — leave empty if no card issued"
                value={form.rfidUid}
                onChange={(e) => setF("rfidUid", e.target.value)}
                style={{ fontFamily: "monospace", letterSpacing: 1 }}
              />
              <div
                style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 5 }}
              >
                Tap the card on the reader with the Serial Monitor open at 115200
                baud to read its UID.
              </div>
            </div>
          </>
        )}
      </div>

      <div style={{ display: "flex", gap: 12, marginTop: 26 }}>
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 2 }}
          onClick={handleSave}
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
  );
}
