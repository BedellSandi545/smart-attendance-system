/** CSV export helpers shared by the lecturer, HOD and admin dashboards. */

import { sortedSessions } from "@/lib/attendance";

export function downloadCSV(rows, filename) {
  const csv = rows
    .map((r) =>
      r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","),
    )
    .join("\n");

  const blob = new Blob([`﻿${csv}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const stamp = () => new Date().toISOString().slice(0, 10);
const label = (course) =>
  (course?.courseCode || course?.courseName || "Course").replace(/[\\/:*?"<>|]/g, "-");

/** Full grid: one row per student, one column per session held. */
export function exportCourseReport(
  course,
  courseId,
  enrollments,
  sessions,
  attendanceData,
) {
  const enrolled = Object.entries(enrollments?.[courseId] || {});
  const courseSessions = sortedSessions(courseId, sessions);

  const header = [
    "Student ID",
    "Student Name",
    ...courseSessions.map(([, s]) => s.date || "Unknown"),
    "Attended",
    "Sessions Held",
    "Total Planned",
    "Attendance %",
    "Eligible",
  ];

  const rows = enrolled.map(([studentId, e]) => {
    const perSession = courseSessions.map(([sessionId]) => {
      const rec = attendanceData?.[courseId]?.[sessionId]?.[studentId];
      return rec?.status === "present" ? "Present" : rec ? "Absent" : "—";
    });
    return [
      studentId,
      e.studentName || studentId,
      ...perSession,
      e.attendedClasses || 0,
      e.totalClasses || 0,
      e.totalPlannedClasses || "—",
      `${Math.round(e.attendancePercentage ?? 0)}%`,
      e.eligibleForExam !== false ? "Yes" : "No",
    ];
  });

  downloadCSV([header, ...rows], `${label(course)}_Attendance_${stamp()}.csv`);
}

/** One session: who was present, who was absent, and when they scanned. */
export function exportSessionReport(
  course,
  courseId,
  sessionId,
  sessionDate,
  enrollments,
  attendanceData,
) {
  const enrolled = Object.entries(enrollments?.[courseId] || {});
  const sessionAtt = attendanceData?.[courseId]?.[sessionId] || {};

  const header = [
    "Student ID",
    "Student Name",
    "Status",
    "Scan Time",
    "Attendance %",
    "Eligible",
  ];

  const rows = enrolled.map(([studentId, e]) => {
    const rec = sessionAtt[studentId];
    return [
      studentId,
      e.studentName || studentId,
      rec?.status === "present" ? "Present" : "Absent",
      rec?.scanTime ? new Date(rec.scanTime).toLocaleTimeString() : "—",
      `${Math.round(e.attendancePercentage ?? 0)}%`,
      e.eligibleForExam !== false ? "Yes" : "No",
    ];
  });

  downloadCSV(
    [header, ...rows],
    `${label(course)}_Session_${sessionDate || stamp()}.csv`,
  );
}

/** Eligibility roster for one course. */
export function exportEligibilityReport(course, courseId, enrollments) {
  const rows = [["Student ID", "Student Name", "Attendance %", "Status"]];
  Object.entries(enrollments?.[courseId] || {}).forEach(([sid, e]) => {
    rows.push([
      sid,
      e.studentName || sid,
      `${Math.round(e.attendancePercentage ?? 0)}%`,
      e.eligibleForExam !== false ? "Eligible" : "Ineligible",
    ]);
  });
  downloadCSV(rows, `${label(course)}_Eligibility_${stamp()}.csv`);
}

/** One row per course — summary across a lecturer's or department's courses. */
export function exportAllCoursesReport(courses, enrollments, filename) {
  const header = [
    "Course Code",
    "Course Name",
    "Lecturer",
    "Status",
    "Enrolled",
    "Eligible",
    "Ineligible",
    "Avg Attendance %",
  ];

  const rows = Object.entries(courses || {}).map(([id, c]) => {
    const enr = Object.entries(enrollments?.[id] || {});
    const eligible = enr.filter(([, e]) => e.eligibleForExam !== false).length;
    const avgPct =
      enr.length > 0
        ? Math.round(
            enr.reduce((a, [, e]) => a + (e.attendancePercentage ?? 0), 0) /
              enr.length,
          )
        : 0;
    return [
      c.courseCode || "—",
      c.courseName,
      c.assignedLecturerName || "—",
      c.status,
      enr.length,
      eligible,
      enr.length - eligible,
      `${avgPct}%`,
    ];
  });

  downloadCSV([header, ...rows], filename || `Courses_Report_${stamp()}.csv`);
}

/** One student's full session-by-session record for a single course. */
export function exportStudentHistory(course, studentName, studentId, history) {
  const header = ["Date", "Status", "Scan Time"];
  const rows = history.map((h) => [
    h.date || "—",
    h.status === "present" ? "Present" : "Absent",
    h.scanTime ? new Date(h.scanTime).toLocaleTimeString() : "—",
  ]);
  downloadCSV(
    [header, ...rows],
    `${label(course)}_${String(studentId).replace(/[\\/]/g, "-")}_History.csv`,
  );
}
