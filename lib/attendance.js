/**
 * Attendance maths shared by every dashboard.
 *
 * The denominator is always the number of sessions planned for the WHOLE
 * course (start date → end date, counting only the configured class days), not
 * the number of sessions held so far. That keeps percentages moving gradually
 * instead of swinging wildly in the first weeks of a semester.
 */

export const ELIGIBILITY_THRESHOLD = 50;

export const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** Number of class sessions scheduled between startDate and endDate. */
export function calcTotalPlanned(startDate, endDate, classDays) {
  if (!startDate || !endDate || !classDays || classDays.length === 0) return 1;

  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (isNaN(start) || isNaN(end) || end < start) return 1;

  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const dayName = cur.toLocaleDateString("en-US", { weekday: "long" });
    if (classDays.includes(dayName)) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return Math.max(1, count);
}

/** attendancePercentage for one enrollment, given the course it belongs to. */
export function calcPercentage(attendedClasses, totalPlanned) {
  if (!totalPlanned) return 0;
  return Math.min(100, Math.round(((attendedClasses || 0) / totalPlanned) * 100));
}

export function isEligible(pct) {
  return (pct ?? 0) >= ELIGIBILITY_THRESHOLD;
}

/** Percentage a student has "so far" — used purely for display context. */
export function pctColor(pct) {
  if (pct >= 75) return "var(--green)";
  if (pct >= ELIGIBILITY_THRESHOLD) return "var(--yellow-dark)";
  return "var(--danger)";
}

export function todayISO() {
  return new Date().toISOString().split("T")[0];
}

/** A course session is "live" only when it was marked for today's date. */
export function hasLiveSession(course) {
  return Boolean(course?.classToday && course?.classTodayDate === todayISO());
}

/**
 * Aggregate figures for a single course.
 * `enrollments` is the whole /Enrollments tree; `courseId` selects the branch.
 */
export function courseStats(courseId, enrollments) {
  const entries = Object.entries(enrollments?.[courseId] || {});
  const eligible = entries.filter(([, e]) => e.eligibleForExam !== false).length;
  const avgPct =
    entries.length > 0
      ? Math.round(
          entries.reduce((a, [, e]) => a + (e.attendancePercentage ?? 0), 0) /
            entries.length,
        )
      : 0;

  return {
    entries,
    enrolled: entries.length,
    eligible,
    ineligible: entries.length - eligible,
    avgPct,
  };
}

/** All sessions of a course, oldest first. */
export function sortedSessions(courseId, sessions) {
  return Object.entries(sessions?.[courseId] || {}).sort((a, b) =>
    (a[1].date || "").localeCompare(b[1].date || ""),
  );
}

/**
 * Session-by-session record for one student in one course.
 * Returns [{ sessionId, date, status, scanTime }] newest first.
 */
export function studentSessionHistory(
  courseId,
  studentId,
  sessions,
  attendanceData,
) {
  return sortedSessions(courseId, sessions)
    .map(([sessionId, session]) => {
      const record = attendanceData?.[courseId]?.[sessionId]?.[studentId];
      return {
        sessionId,
        date: session.date || "",
        status: record?.status === "present" ? "present" : "absent",
        scanTime: record?.scanTime || null,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Present / absent counts for one held session. */
export function sessionStats(courseId, sessionId, enrollments, attendanceData) {
  const enrolled = Object.keys(enrollments?.[courseId] || {});
  const records = attendanceData?.[courseId]?.[sessionId] || {};
  const present = enrolled.filter(
    (sid) => records[sid]?.status === "present",
  ).length;

  return {
    total: enrolled.length,
    present,
    absent: enrolled.length - present,
    pct: enrolled.length > 0 ? Math.round((present / enrolled.length) * 100) : 0,
  };
}

/** Human date, e.g. "12 Mar 2026". Falls back to the raw string. */
export function formatDate(value) {
  if (!value) return "—";
  const d = new Date(`${value}T00:00:00`);
  if (isNaN(d)) return value;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (isNaN(d)) return String(value);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTimeOnly(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (isNaN(d)) return String(value);
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
