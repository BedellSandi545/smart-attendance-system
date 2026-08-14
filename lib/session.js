"use client";

/**
 * Class-session lifecycle, shared by the lecturer dashboard and the lecturer
 * detail pages so a session behaves identically wherever it is started, ended
 * or corrected from.
 */

import { get, push, ref, set, update } from "firebase/database";
import { db } from "@/lib/firebase";
import { AppError } from "@/lib/errors";
import { calcTotalPlanned, todayISO } from "@/lib/attendance";

/**
 * Opens today's session: creates the ClassSession record, points the course at
 * it, and pre-marks every enrolled student absent so the roster is complete
 * before a single card is scanned.
 */
export async function startClassSession(courseId, course, enrollments) {
  if (!course) throw new AppError("This course could not be found.");
  if (course.status !== "active") {
    throw new AppError(
      "Start the course before marking a class — only active courses can hold sessions.",
    );
  }

  const today = todayISO();
  if (course.classToday && course.classTodayDate === today) {
    throw new AppError("A session for today is already open.");
  }

  const enrolled = enrollments?.[courseId] || {};
  if (Object.keys(enrolled).length === 0) {
    throw new AppError(
      "No students are enrolled yet. Share the enrollment key before starting a session.",
    );
  }

  const sessionRef = push(ref(db, `/ClassSessions/${courseId}`));
  const sessionId = sessionRef.key;

  await set(sessionRef, {
    date: today,
    markedByLecturer: true,
    createdAt: Date.now(),
  });

  const updates = {
    [`/Courses/${courseId}/classToday`]: true,
    [`/Courses/${courseId}/classTodayDate`]: today,
    [`/Courses/${courseId}/activeSessionId`]: sessionId,
  };

  Object.keys(enrolled).forEach((studentId) => {
    updates[`/Attendance/${courseId}/${sessionId}/${studentId}`] = {
      status: "absent",
      scanTime: null,
      studentId,
    };
  });

  await update(ref(db), updates);
  return sessionId;
}

/**
 * Closes the open session and recalculates every enrolled student's running
 * totals, percentage and exam eligibility.
 */
export async function finalizeClassSession(courseId, course, enrollments) {
  if (!course) throw new AppError("This course could not be found.");

  const sessionId = course.activeSessionId;
  if (!sessionId) {
    throw new AppError("There is no open session to close for this course.");
  }

  const enrolled = enrollments?.[courseId] || {};
  const totalPlanned = calcTotalPlanned(
    course.startDate,
    course.endDate,
    course.days || [],
  );

  const sessionSnap = await get(ref(db, `/Attendance/${courseId}/${sessionId}`));
  const records = sessionSnap.val() || {};

  const updates = {};
  let presentCount = 0;

  for (const [studentId, enrollment] of Object.entries(enrolled)) {
    const wasPresent = records[studentId]?.status === "present";
    if (wasPresent) presentCount++;

    const totalHeld = (enrollment.totalClasses || 0) + 1;
    const attended = (enrollment.attendedClasses || 0) + (wasPresent ? 1 : 0);
    const pct = Math.min(100, Math.round((attended / totalPlanned) * 100));

    const base = `/Enrollments/${courseId}/${studentId}`;
    updates[`${base}/totalClasses`] = totalHeld;
    updates[`${base}/attendedClasses`] = attended;
    updates[`${base}/totalPlannedClasses`] = totalPlanned;
    updates[`${base}/attendancePercentage`] = pct;
    updates[`${base}/eligibleForExam`] = pct >= 50;
  }

  updates[`/Courses/${courseId}/classToday`] = false;
  updates[`/Courses/${courseId}/classTodayDate`] = "";
  updates[`/Courses/${courseId}/activeSessionId`] = "";
  updates[`/ClassSessions/${courseId}/${sessionId}/finalizedAt`] = Date.now();
  updates[`/ClassSessions/${courseId}/${sessionId}/presentCount`] = presentCount;

  await update(ref(db), updates);

  return { presentCount, total: Object.keys(enrolled).length };
}

/**
 * Marks one student present/absent for a session that has already been
 * finalised, and repairs their totals so reports stay consistent.
 *
 * This is the manual fallback for a card that will not read — the lecturer
 * makes the correction and it is recorded like any other attendance entry.
 */
export async function correctAttendance({
  courseId,
  course,
  sessionId,
  studentId,
  present,
  enrollment,
  sessionFinalized,
}) {
  const current = await get(
    ref(db, `/Attendance/${courseId}/${sessionId}/${studentId}/status`),
  );
  const wasPresent = current.val() === "present";
  if (wasPresent === present) return { changed: false };

  const updates = {
    [`/Attendance/${courseId}/${sessionId}/${studentId}`]: {
      status: present ? "present" : "absent",
      scanTime: present ? new Date().toISOString() : null,
      studentId,
      markedManually: true,
    },
  };

  // Only a finalised session has already been folded into the running totals,
  // so only then does a correction need to adjust them.
  if (sessionFinalized && enrollment) {
    const totalPlanned =
      enrollment.totalPlannedClasses ||
      calcTotalPlanned(course?.startDate, course?.endDate, course?.days || []);
    const attended = Math.max(
      0,
      (enrollment.attendedClasses || 0) + (present ? 1 : -1),
    );
    const pct = Math.min(100, Math.round((attended / totalPlanned) * 100));

    const base = `/Enrollments/${courseId}/${studentId}`;
    updates[`${base}/attendedClasses`] = attended;
    updates[`${base}/attendancePercentage`] = pct;
    updates[`${base}/eligibleForExam`] = pct >= 50;
  }

  if (present) {
    updates[`/Enrollments/${courseId}/${studentId}/lastScan`] =
      new Date().toISOString();
  }

  await update(ref(db), updates);
  return { changed: true };
}
