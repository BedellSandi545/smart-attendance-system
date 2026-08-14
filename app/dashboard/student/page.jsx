"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { get, ref, set } from "firebase/database";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Eye,
  GraduationCap,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  PlusCircle,
  ShieldCheck,
  TrendingUp,
  User,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { db } from "@/lib/firebase";
import { AppError, friendlyError } from "@/lib/errors";
import {
  ELIGIBILITY_THRESHOLD,
  calcTotalPlanned,
  formatDate,
  pctColor,
} from "@/lib/attendance";
import { STUDENT_NAV } from "@/lib/nav";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import {
  AttendanceRing,
  EligibilityBadge,
  EmptyState,
  ErrorBanner,
  ErrorScreen,
  Field,
  FieldGrid,
  LoadingScreen,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
  Toast,
  useToast,
} from "@/components/ui";

const PATHS = {
  courses: "/Courses",
  enrollments: "/Enrollments",
  sessions: "/ClassSessions",
};

const PANEL_IDS = STUDENT_NAV.map((n) => n.id);

const PANEL_META = {
  overview: { title: "Student Dashboard", sub: "Your attendance at a glance" },
  courses: { title: "My Courses", sub: "Your enrolled courses and attendance" },
  enroll: { title: "Enroll in Course", sub: "Join a course with an enrollment key" },
  profile: { title: "My Profile", sub: "Your account information" },
};

const CHART_TOOLTIP = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--text)",
};

export default function StudentDashboardRoute() {
  return (
    <Suspense
      fallback={
        <LoadingScreen message="Loading your dashboard..." color="var(--cyan)" />
      }
    >
      <StudentDashboard />
    </Suspense>
  );
}

function StudentDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const guard = useRoleGuard("student");
  const { data, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [enrollKey, setEnrollKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [enrollError, setEnrollError] = useState("");

  const requested = searchParams.get("panel");
  const activePanel = PANEL_IDS.includes(requested) ? requested : "overview";
  const goPanel = (id) => router.push(`/dashboard/student?panel=${id}`);

  const allCourses = useMemo(() => data.courses || {}, [data.courses]);
  const allEnrollments = useMemo(
    () => data.enrollments || {},
    [data.enrollments],
  );
  const sessions = useMemo(() => data.sessions || {}, [data.sessions]);

  const studentId = guard.user?.studentId;
  const dept = guard.user?.department;

  // Only courses in the student's own department can be joined.
  const deptCourses = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(allCourses).filter(([, c]) => c.department === dept),
      ),
    [allCourses, dept],
  );

  const enrolled = useMemo(() => {
    if (!studentId) return [];
    return Object.entries(allCourses)
      .filter(([id]) => allEnrollments[id]?.[studentId])
      .map(([id, course]) => {
        const enroll = allEnrollments[id][studentId];
        const totalPlanned =
          course.totalPlannedClasses ||
          calcTotalPlanned(course.startDate, course.endDate, course.days || []);
        const held = Object.keys(sessions[id] || {}).length;
        return { id, course, enroll, totalPlanned, held };
      });
  }, [allCourses, allEnrollments, sessions, studentId]);

  const activeCourses = enrolled.filter((e) => e.course.status === "active");
  const eligibleCount = enrolled.filter(
    (e) => e.enroll.eligibleForExam !== false,
  ).length;
  const avgAttendance = enrolled.length
    ? Math.round(
        enrolled.reduce((a, e) => a + (e.enroll.attendancePercentage ?? 0), 0) /
          enrolled.length,
      )
    : 0;
  const atRisk = enrolled.filter((e) => e.enroll.eligibleForExam === false);

  /* ── Enrollment ────────────────────────────────────────── */

  const handleEnroll = async () => {
    setEnrollError("");
    const key = enrollKey.trim().toUpperCase();
    if (!key) {
      setEnrollError("Please enter your enrollment key.");
      return;
    }

    setSubmitting(true);
    try {
      if (!studentId) {
        throw new AppError(
          "Your Student ID has not been set yet. Contact your system administrator before enrolling.",
        );
      }

      const match = Object.entries(deptCourses).find(
        ([, c]) => c.enrollmentKey?.toUpperCase() === key,
      );
      if (!match) {
        const otherDept = Object.values(allCourses).find(
          (c) => c.enrollmentKey?.toUpperCase() === key,
        );
        throw new AppError(
          otherDept
            ? `That key belongs to a course in the ${otherDept.department} department — you can only join ${dept} courses.`
            : "Invalid enrollment key. Check it with your lecturer and try again.",
        );
      }

      const [courseId, course] = match;
      if (course.status === "ended") {
        throw new AppError(
          `"${course.courseName}" has already ended and is no longer accepting enrollments.`,
        );
      }

      const existing = await get(
        ref(db, `/Enrollments/${courseId}/${studentId}`),
      );
      if (existing.exists()) {
        throw new AppError(`You are already enrolled in "${course.courseName}".`);
      }

      const totalPlanned = calcTotalPlanned(
        course.startDate,
        course.endDate,
        course.days || [],
      );

      // No sessions have been held for this student yet, so they start fully
      // eligible; the first finalised session replaces these figures.
      await set(ref(db, `/Enrollments/${courseId}/${studentId}`), {
        studentName: guard.user.name,
        studentId,
        enrolledAt: Date.now(),
        totalClasses: 0,
        attendedClasses: 0,
        totalPlannedClasses: totalPlanned,
        attendancePercentage: 100,
        eligibleForExam: true,
        lastScan: "",
      });

      showToast(`You are now enrolled in "${course.courseName}".`);
      setEnrollKey("");
      goPanel("courses");
    } catch (err) {
      setEnrollError(friendlyError(err, "Could not complete the enrollment."));
    } finally {
      setSubmitting(false);
    }
  };

  /* ── Guard states ──────────────────────────────────────── */

  if (guard.status === "loading") {
    return (
      <LoadingScreen message="Loading your dashboard..." color="var(--cyan)" />
    );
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

  /* ── Charts ────────────────────────────────────────────── */

  const barData = enrolled.map((e) => ({
    name: (e.course.courseCode || e.course.courseName).slice(0, 12),
    pct: Math.round(e.enroll.attendancePercentage ?? 0),
  }));

  const eligibilityPie = [
    { name: "Eligible", value: eligibleCount, color: "#38b000" },
    {
      name: "At Risk",
      value: enrolled.length - eligibleCount,
      color: "#e63946",
    },
  ].filter((d) => d.value > 0);

  const topbarActions =
    activePanel === "overview" || activePanel === "courses" ? (
      <button className="btn btn-cyan btn-sm" onClick={() => goPanel("enroll")}>
        <PlusCircle size={14} /> Enroll in a Course
      </button>
    ) : null;

  const { title, sub } = PANEL_META[activePanel] || PANEL_META.overview;

  return (
    <DashboardShell
      role="student"
      user={guard.user}
      activeId={activePanel}
      title={title}
      subtitle={
        activePanel === "overview"
          ? `Welcome back, ${guard.user.name?.split(" ")[0] || "student"}!`
          : sub
      }
      actions={topbarActions}
      sidebarExtras={
        <>
          <SidebarChip
            label="Student ID"
            value={guard.user.studentId || "Not assigned"}
            tone="cyan"
          />
          <SidebarChip
            label="RFID Card UID"
            value={guard.user.rfidUid || "Not assigned"}
            tone="green"
          />
        </>
      }
    >
      <ErrorBanner message={error} onDismiss={clearError} />

      {/* ═══ Overview ═══ */}
      {activePanel === "overview" && (
        <div className="fade-in">
          <StatGrid columns={4}>
            <StatCard
              label="Enrolled Courses"
              value={enrolled.length}
              Icon={BookOpen}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Active Courses"
              value={activeCourses.length}
              Icon={Activity}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label="Avg Attendance"
              value={enrolled.length ? `${avgAttendance}%` : "—"}
              Icon={TrendingUp}
              color={pctColor(avgAttendance)}
              bg="var(--surface-alt)"
            />
            <StatCard
              label="Exam Eligible"
              value={`${eligibleCount} / ${enrolled.length}`}
              Icon={ShieldCheck}
              color="var(--green)"
              bg="var(--green-bg)"
            />
          </StatGrid>

          {!guard.user.rfidUid && (
            <div className="alert alert-warning" style={{ marginBottom: 20 }}>
              <CreditCard size={16} style={{ flexShrink: 0 }} />
              <span>
                No RFID card is linked to your account yet, so the reader cannot
                mark you present. Contact your system administrator before your
                next class.
              </span>
            </div>
          )}

          {atRisk.length > 0 && (
            <div className="alert alert-error" style={{ marginBottom: 20 }}>
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>
                You are below {ELIGIBILITY_THRESHOLD}% in{" "}
                <strong>{atRisk.map((e) => e.course.courseName).join(", ")}</strong>
                . Students below {ELIGIBILITY_THRESHOLD}% are not eligible for CAT
                or final examinations.
              </span>
            </div>
          )}

          {enrolled.length > 0 && (
            <div className="chart-grid">
              <div className="card" style={{ padding: 20 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 15,
                  }}
                >
                  Attendance % by Course
                </div>
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  Your attendance against the {ELIGIBILITY_THRESHOLD}% eligibility
                  line
                </p>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart
                    data={barData}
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
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP}
                      formatter={(v) => [`${v}%`, "Attendance"]}
                    />
                    <ReferenceLine
                      y={ELIGIBILITY_THRESHOLD}
                      stroke="var(--yellow-dark)"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <Bar dataKey="pct" name="Attendance %" radius={[4, 4, 0, 0]}>
                      {barData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={
                            entry.pct >= 75
                              ? "#38b000"
                              : entry.pct >= ELIGIBILITY_THRESHOLD
                                ? "#fcf300"
                                : "#e63946"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="card" style={{ padding: 20 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 15,
                  }}
                >
                  Course Eligibility
                </div>
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: 16,
                  }}
                >
                  Where you currently stand for examinations
                </p>
                {eligibilityPie.length > 0 ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie
                        data={eligibilityPie}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={78}
                        dataKey="value"
                        paddingAngle={4}
                        strokeWidth={0}
                      >
                        {eligibilityPie.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={CHART_TOOLTIP} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : null}
              </div>
            </div>
          )}

          {enrolled.length > 0 ? (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 14,
                }}
              >
                <h2
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 15,
                    fontWeight: 700,
                  }}
                >
                  Attendance Overview
                </h2>
                {enrolled.length > 6 && (
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => goPanel("courses")}
                  >
                    View All <ChevronRight size={13} />
                  </button>
                )}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))",
                  gap: 14,
                }}
              >
                {enrolled.slice(0, 6).map(({ id, course, enroll }) => (
                  <div
                    key={id}
                    className="card card-hover"
                    style={{
                      padding: 18,
                      display: "flex",
                      alignItems: "center",
                      gap: 16,
                      cursor: "pointer",
                    }}
                    onClick={() =>
                      router.push(`/dashboard/student/courses/${id}`)
                    }
                  >
                    <AttendanceRing
                      pct={Math.round(enroll.attendancePercentage ?? 0)}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontFamily: "var(--font-display)",
                          fontWeight: 700,
                          fontSize: 14,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          marginBottom: 3,
                        }}
                      >
                        {course.courseName}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted)",
                          marginBottom: 8,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {course.assignedLecturerName || "No lecturer assigned"}
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <StatusBadge status={course.status} />
                        <EligibilityBadge
                          eligible={enroll.eligibleForExam !== false}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="card">
              <EmptyState
                Icon={BookOpen}
                title="No courses yet"
                message={`You have not enrolled in any course in the ${dept} department. Ask your lecturer for an enrollment key to get started.`}
                action={
                  <button
                    className="btn btn-cyan"
                    onClick={() => goPanel("enroll")}
                  >
                    <PlusCircle size={15} /> Enroll in a Course
                  </button>
                }
              />
            </div>
          )}
        </div>
      )}

      {/* ═══ My Courses ═══ */}
      {activePanel === "courses" && (
        <div className="fade-in">
          {enrolled.length === 0 ? (
            <div className="card">
              <EmptyState
                Icon={BookOpen}
                title="No enrolled courses"
                message="Use an enrollment key from your lecturer or HOD to join a course."
                action={
                  <button
                    className="btn btn-cyan"
                    onClick={() => goPanel("enroll")}
                  >
                    <PlusCircle size={15} /> Enroll in a Course
                  </button>
                }
              />
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(360px, 1fr))",
                gap: 20,
              }}
            >
              {enrolled.map(({ id, course, enroll, totalPlanned, held }) => {
                const pct = Math.round(enroll.attendancePercentage ?? 0);
                const eligible = enroll.eligibleForExam !== false;
                const attended = enroll.attendedClasses ?? 0;
                return (
                  <div
                    key={id}
                    className="card"
                    style={{ padding: 0, overflow: "hidden" }}
                  >
                    <div
                      style={{
                        height: 4,
                        background: eligible
                          ? "linear-gradient(90deg, var(--green), var(--cyan))"
                          : "linear-gradient(90deg, var(--danger), #f97316)",
                      }}
                    />
                    <div style={{ padding: 22 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 12,
                          marginBottom: 16,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontFamily: "var(--font-display)",
                              fontWeight: 700,
                              fontSize: 16,
                              marginBottom: 4,
                            }}
                          >
                            {course.courseName}
                          </div>
                          {course.courseCode && (
                            <div
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                color: "var(--cyan-dark)",
                                background: "var(--cyan-bg)",
                                padding: "2px 8px",
                                borderRadius: 4,
                                display: "inline-block",
                                marginBottom: 5,
                              }}
                            >
                              {course.courseCode}
                            </div>
                          )}
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted)",
                              display: "flex",
                              alignItems: "center",
                              gap: 5,
                            }}
                          >
                            <User size={11} />
                            {course.assignedLecturerName ||
                              "No lecturer assigned"}
                          </div>
                        </div>
                        <StatusBadge status={course.status} />
                      </div>

                      <div style={{ marginBottom: 16 }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: 7,
                          }}
                        >
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 5,
                              fontSize: 12,
                              color: "var(--text-muted)",
                            }}
                          >
                            <TrendingUp size={13} /> Attendance
                          </span>
                          <span
                            style={{
                              fontSize: 15,
                              fontWeight: 800,
                              color: pctColor(pct),
                              fontFamily: "var(--font-display)",
                            }}
                          >
                            {pct}%
                          </span>
                        </div>
                        <div
                          style={{
                            height: 6,
                            background: "var(--surface-alt)",
                            borderRadius: 99,
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              height: "100%",
                              width: `${pct}%`,
                              background: pctColor(pct),
                              borderRadius: 99,
                              transition: "width 0.6s ease",
                            }}
                          />
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginTop: 5,
                          }}
                        >
                          <span
                            style={{ fontSize: 11, color: "var(--text-faint)" }}
                          >
                            {attended} of {totalPlanned} planned session
                            {totalPlanned !== 1 ? "s" : ""} attended
                          </span>
                          <span
                            style={{ fontSize: 11, color: "var(--text-faint)" }}
                          >
                            {held} held so far
                          </span>
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          padding: "10px 14px",
                          borderRadius: 9,
                          background: eligible
                            ? "var(--green-bg)"
                            : "var(--danger-bg)",
                          border: `1px solid ${eligible ? "#bbf7d0" : "#fecaca"}`,
                          marginBottom: 16,
                        }}
                      >
                        {eligible ? (
                          <CheckCircle2 size={16} color="var(--green-dark)" />
                        ) : (
                          <XCircle size={16} color="var(--danger)" />
                        )}
                        <div>
                          <div
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                              color: eligible
                                ? "var(--green-dark)"
                                : "var(--danger)",
                            }}
                          >
                            Exam Eligibility
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 500,
                              color: eligible
                                ? "var(--green-dark)"
                                : "var(--danger)",
                            }}
                          >
                            {eligible
                              ? "Eligible for CAT & Final Exam"
                              : `Not eligible — below ${ELIGIBILITY_THRESHOLD}% attendance`}
                          </div>
                        </div>
                      </div>

                      <div
                        className="field-grid field-grid-2"
                        style={{ marginBottom: 16 }}
                      >
                        {[
                          {
                            Icon: Calendar,
                            label: "Days",
                            value:
                              (course.days || [])
                                .map((d) => d.slice(0, 3))
                                .join(", ") || "—",
                          },
                          {
                            Icon: Clock,
                            label: "Time",
                            value:
                              course.startTime && course.endTime
                                ? `${course.startTime} – ${course.endTime}`
                                : "—",
                          },
                          {
                            Icon: Calendar,
                            label: "Start",
                            value: formatDate(course.startDate),
                          },
                          {
                            Icon: Calendar,
                            label: "End",
                            value: formatDate(course.endDate),
                          },
                        ].map((d) => (
                          <div
                            key={d.label}
                            style={{
                              padding: "8px 11px",
                              background: "var(--surface-alt)",
                              borderRadius: 8,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 5,
                                fontSize: 10,
                                color: "var(--text-muted)",
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                                marginBottom: 3,
                              }}
                            >
                              <d.Icon size={10} /> {d.label}
                            </div>
                            <div style={{ fontSize: 12, fontWeight: 600 }}>
                              {d.value}
                            </div>
                          </div>
                        ))}
                      </div>

                      <button
                        className="btn btn-cyan btn-full btn-sm"
                        onClick={() =>
                          router.push(`/dashboard/student/courses/${id}`)
                        }
                      >
                        <Eye size={14} /> View my attendance record
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══ Enroll ═══ */}
      {activePanel === "enroll" && (
        <div className="fade-in" style={{ maxWidth: 540 }}>
          <div className="card" style={{ padding: 32 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 16,
                background: "var(--cyan-bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 18px",
              }}
            >
              <KeyRound size={26} color="var(--cyan-dark)" strokeWidth={1.7} />
            </div>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 20,
                fontWeight: 700,
                marginBottom: 6,
                textAlign: "center",
              }}
            >
              Enroll in a Course
            </h3>
            <p
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                marginBottom: 26,
                textAlign: "center",
                lineHeight: 1.7,
              }}
            >
              Enter the enrollment key given by your lecturer or HOD to join a
              course in the <strong>{dept}</strong> department.
            </p>

            {enrollError && (
              <div className="alert alert-error" style={{ marginBottom: 18 }}>
                <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                {enrollError}
              </div>
            )}

            <label className="form-label">Enrollment Key</label>
            <input
              className="form-input"
              placeholder="e.g. ABC1234"
              value={enrollKey}
              onChange={(e) => {
                setEnrollKey(e.target.value.toUpperCase());
                setEnrollError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && handleEnroll()}
              style={{
                fontFamily: "monospace",
                fontWeight: 700,
                letterSpacing: 4,
                fontSize: 20,
                textAlign: "center",
                padding: 14,
              }}
            />
            <div
              style={{ fontSize: 11, color: "var(--text-muted)", margin: "6px 0 20px" }}
            >
              Keys are not case-sensitive.
            </div>

            <button
              className="btn btn-cyan btn-full"
              onClick={handleEnroll}
              disabled={submitting || !enrollKey.trim()}
              style={{ fontSize: 15, padding: "13px 20px", gap: 8 }}
            >
              {submitting ? (
                <>
                  <Loader2
                    size={16}
                    style={{ animation: "spin 0.7s linear infinite" }}
                  />{" "}
                  Enrolling...
                </>
              ) : (
                <>
                  <PlusCircle size={16} /> Enroll Now
                </>
              )}
            </button>

            {(!guard.user.studentId || !guard.user.rfidUid) && (
              <div className="alert alert-warning" style={{ marginTop: 20 }}>
                <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                <span>
                  {!guard.user.studentId
                    ? "Your Student ID has not been set — you cannot enroll until an administrator assigns one."
                    : "Your RFID card UID has not been set — the reader will not be able to mark you present."}{" "}
                  Contact your system administrator.
                </span>
              </div>
            )}
          </div>

          {enrolled.length > 0 && (
            <SectionCard
              title={`Already Enrolled (${enrolled.length})`}
              subtitle="Courses you have already joined"
              padded={false}
            >
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Course</th>
                      <th>Attendance</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enrolled.map(({ id, course, enroll }) => (
                      <tr
                        key={id}
                        className="row-link"
                        onClick={() =>
                          router.push(`/dashboard/student/courses/${id}`)
                        }
                      >
                        <td>
                          <div style={{ fontWeight: 600 }}>{course.courseName}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {course.courseCode || "—"}
                          </div>
                        </td>
                        <td
                          style={{
                            fontWeight: 700,
                            color: pctColor(
                              Math.round(enroll.attendancePercentage ?? 0),
                            ),
                          }}
                        >
                          {Math.round(enroll.attendancePercentage ?? 0)}%
                        </td>
                        <td>
                          <StatusBadge status={course.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {/* ═══ Profile ═══ */}
      {activePanel === "profile" && (
        <div className="fade-in" style={{ maxWidth: 620 }}>
          <div className="card" style={{ padding: 28, marginBottom: 20 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 20,
                marginBottom: 24,
                paddingBottom: 24,
                borderBottom: "1px solid var(--border)",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: "50%",
                  background:
                    "linear-gradient(135deg, var(--cyan), var(--cyan-dark))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: "var(--font-display)",
                  fontWeight: 800,
                  fontSize: 26,
                  color: "#fff",
                  flexShrink: 0,
                }}
              >
                {guard.user.name?.[0]?.toUpperCase() || "S"}
              </div>
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 20,
                    marginBottom: 2,
                  }}
                >
                  {guard.user.name}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginBottom: 8,
                  }}
                >
                  {guard.user.email}
                </div>
                <span
                  style={{
                    fontSize: 12,
                    color: "var(--cyan-dark)",
                    background: "var(--cyan-bg)",
                    padding: "3px 12px",
                    borderRadius: 99,
                    fontWeight: 600,
                  }}
                >
                  Year {guard.user.year || "1"} Student
                </span>
              </div>
            </div>

            <FieldGrid columns={2}>
              <Field label="Full Name" value={guard.user.name} />
              <Field label="Department" value={guard.user.department} />
              <Field label="Year" value={`Year ${guard.user.year || "1"}`} />
              <Field label="Phone" value={guard.user.phone || "Not set"} />
              <Field
                label="Student ID"
                value={guard.user.studentId || "Not assigned"}
                accent="cyan"
                mono
              />
              <Field
                label="RFID Card UID"
                value={guard.user.rfidUid || "Not assigned"}
                accent="green"
                mono
              />
              <Field label="Email Address" value={guard.user.email} span />
            </FieldGrid>
          </div>

          <SectionCard
            title="Password & Security"
            subtitle="Passwords are changed through an emailed reset link"
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontSize: 13,
                color: "var(--text-muted)",
                lineHeight: 1.6,
              }}
            >
              <ShieldCheck size={16} style={{ flexShrink: 0 }} />
              Choose <strong>Change Password</strong> in the account menu at the
              top right — a reset link will be sent to {guard.user.email}.
            </div>
          </SectionCard>

          <SectionCard
            title="Contact & Support"
            subtitle="Who to ask when something looks wrong"
          >
            <ul
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                paddingLeft: 18,
                lineHeight: 2,
              }}
            >
              <li>
                <Mail size={12} style={{ display: "inline", marginRight: 6 }} />
                A missing or wrong Student ID or RFID card — your system
                administrator.
              </li>
              <li>
                <Building2
                  size={12}
                  style={{ display: "inline", marginRight: 6 }}
                />
                An enrollment key that does not work — your lecturer or Head of
                Department.
              </li>
              <li>
                <GraduationCap
                  size={12}
                  style={{ display: "inline", marginRight: 6 }}
                />
                An attendance record you believe is wrong — your lecturer can
                review and correct that session.
              </li>
              <li>
                <Phone size={12} style={{ display: "inline", marginRight: 6 }} />
                Keep your phone number up to date with the administration office.
              </li>
            </ul>
          </SectionCard>
        </div>
      )}

      <Toast toast={toast} />
    </DashboardShell>
  );
}

function SidebarChip({ label, value, tone }) {
  const colors = {
    cyan: {
      bg: "rgba(72,202,228,0.08)",
      border: "rgba(72,202,228,0.18)",
      text: "var(--cyan-light)",
    },
    green: {
      bg: "rgba(56,176,0,0.08)",
      border: "rgba(56,176,0,0.18)",
      text: "var(--green-light)",
    },
  }[tone];

  return (
    <div
      style={{
        padding: "10px 12px",
        borderRadius: 10,
        background: colors.bg,
        border: `1px solid ${colors.border}`,
        marginBottom: 8,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 3,
        }}
      >
        <CreditCard size={12} color={colors.text} />
        <span
          style={{
            fontSize: 10,
            color: "var(--sidebar-text)",
            textTransform: "uppercase",
            letterSpacing: "0.8px",
            fontWeight: 600,
          }}
        >
          {label}
        </span>
      </div>
      <div
        style={{
          fontSize: 12.5,
          fontWeight: 700,
          color: colors.text,
          fontFamily: "monospace",
          letterSpacing: 1,
          wordBreak: "break-all",
        }}
      >
        {value}
      </div>
    </div>
  );
}
