"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import { ref, remove, set, update } from "firebase/database";
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Building2,
  CheckCircle2,
  CreditCard,
  DoorOpen,
  Eye,
  GraduationCap,
  KeyRound,
  Pencil,
  Power,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { auth, db, secondaryAuth } from "@/lib/firebase";
import { AppError, friendlyError, readApiResponse } from "@/lib/errors";
import { formatDateTime } from "@/lib/attendance";
import { ADMIN_NAV } from "@/lib/nav";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRealtime } from "@/hooks/useRealtime";
import DashboardShell from "@/components/DashboardShell";
import EditUserModal from "@/components/EditUserModal";
import {
  Avatar,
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
  Toast,
  useToast,
} from "@/components/ui";

const PATHS = {
  users: "/Users",
  departments: "/Departments",
  rooms: "/Rooms",
  courses: "/Courses",
  enrollments: "/Enrollments",
};

const PANEL_IDS = [...ADMIN_NAV.map((n) => n.id), "profile"];

const ROLE_BADGE = {
  systemAdmin: "badge-cyan",
  hod: "badge-green",
  lecturer: "badge-yellow",
  student: "badge-gray",
};

const PANEL_META = {
  overview: {
    title: "Dashboard Overview",
    sub: "System summary and recent activity",
  },
  hods: { title: "HOD Accounts", sub: "Manage Heads of Department" },
  lecturers: { title: "Lecturer Accounts", sub: "Manage lecturer accounts" },
  students: {
    title: "Student Accounts",
    sub: "Manage student accounts and RFID cards",
  },
  departments: { title: "Departments", sub: "Manage school departments" },
  rooms: {
    title: "Rooms & Classrooms",
    sub: "Manage rooms for RFID reader assignment",
  },
  alerts: {
    title: "Notifications",
    sub: "Issues that need an administrator's attention",
  },
  profile: { title: "My Profile", sub: "Your administrator account" },
};

const CHART_TOOLTIP = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--text)",
};

export default function AdminDashboardRoute() {
  return (
    <Suspense
      fallback={
        <LoadingScreen message="Loading dashboard..." color="var(--yellow-dark)" />
      }
    >
      <AdminDashboard />
    </Suspense>
  );
}

function AdminDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const guard = useRoleGuard("systemAdmin");
  const { data, error, clearError } = useRealtime(
    PATHS,
    guard.status === "ready",
  );

  const { toast, showToast } = useToast();
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [editUser, setEditUser] = useState(null);
  const [rfidTarget, setRfidTarget] = useState(null);

  const requested = searchParams.get("panel");
  const activePanel = PANEL_IDS.includes(requested) ? requested : "overview";
  const goPanel = (id) => {
    setSearch("");
    router.push(`/dashboard/admin?panel=${id}`);
  };

  const users = useMemo(() => data.users || {}, [data.users]);
  const departments = useMemo(() => data.departments || {}, [data.departments]);
  const rooms = useMemo(() => data.rooms || {}, [data.rooms]);
  const courses = useMemo(() => data.courses || {}, [data.courses]);
  const enrollments = useMemo(() => data.enrollments || {}, [data.enrollments]);

  const userList = Object.entries(users);
  const hods = userList.filter(([, u]) => u.role === "hod");
  const lecturers = userList.filter(([, u]) => u.role === "lecturer");
  const students = userList.filter(([, u]) => u.role === "student");
  const deptList = Object.entries(departments);
  const roomList = Object.entries(rooms);

  /* ── Notifications ─────────────────────────────────────── */
  const alerts = useMemo(() => {
    const list = [];

    students.forEach(([uid, u]) => {
      if (!u.studentId) {
        list.push({
          key: `sid-${uid}`,
          level: "error",
          Icon: CreditCard,
          title: `${u.name} has no Student ID`,
          detail:
            "Without a school ID this student cannot enroll in any course.",
          href: `/dashboard/admin/users/${uid}`,
        });
      } else if (!u.rfidUid) {
        list.push({
          key: `rfid-${uid}`,
          level: "warning",
          Icon: CreditCard,
          title: `${u.name} has no RFID card assigned`,
          detail:
            "The reader cannot mark this student present until a card UID is set.",
          href: `/dashboard/admin/users/${uid}`,
        });
      }
    });

    // Two students sharing a card would make scanning ambiguous.
    const byRfid = {};
    students.forEach(([uid, u]) => {
      if (!u.rfidUid) return;
      const key = u.rfidUid.toUpperCase();
      (byRfid[key] = byRfid[key] || []).push({ uid, name: u.name });
    });
    Object.entries(byRfid).forEach(([card, holders]) => {
      if (holders.length > 1) {
        list.push({
          key: `dup-${card}`,
          level: "error",
          Icon: AlertTriangle,
          title: `RFID card ${card} is assigned to ${holders.length} students`,
          detail: holders.map((h) => h.name).join(", "),
          href: `/dashboard/admin/users/${holders[0].uid}`,
        });
      }
    });

    deptList.forEach(([code, d]) => {
      const hasHod = hods.some(([, u]) => u.department === code);
      if (!hasHod) {
        list.push({
          key: `hod-${code}`,
          level: "warning",
          Icon: Users,
          title: `${d.name} has no Head of Department`,
          detail: "Courses cannot be created for a department without an HOD.",
          href: `/dashboard/admin/departments/${code}`,
        });
      }
    });

    Object.entries(courses).forEach(([id, c]) => {
      if (!c.assignedLecturer) {
        list.push({
          key: `lect-${id}`,
          level: "warning",
          Icon: BookOpen,
          title: `"${c.courseName}" has no lecturer assigned`,
          detail: "The Head of Department needs to assign a lecturer.",
        });
      }
    });

    userList.forEach(([uid, u]) => {
      if (u.active === false) {
        list.push({
          key: `inactive-${uid}`,
          level: "info",
          Icon: Power,
          title: `${u.name}'s account is deactivated`,
          detail: `${u.role} — cannot sign in until reactivated.`,
          href: `/dashboard/admin/users/${uid}`,
        });
      }
    });

    // Students who have already fallen below the exam threshold.
    Object.entries(enrollments).forEach(([courseId, roster]) => {
      Object.entries(roster || {}).forEach(([studentId, e]) => {
        if (e.eligibleForExam === false) {
          list.push({
            key: `elig-${courseId}-${studentId}`,
            level: "warning",
            Icon: ShieldCheck,
            title: `${e.studentName || studentId} is below 50% in ${
              courses[courseId]?.courseName || "a course"
            }`,
            detail: `Currently ${Math.round(
              e.attendancePercentage ?? 0,
            )}% — not eligible for CAT or final examinations.`,
          });
        }
      });
    });

    const order = { error: 0, warning: 1, info: 2 };
    return list.sort((a, b) => order[a.level] - order[b.level]);
  }, [students, hods, deptList, courses, enrollments, userList]);

  /* ── Helpers ───────────────────────────────────────────── */

  const setF = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const openModal = (type) => {
    setForm({});
    setFormError("");
    setModal(type);
  };

  const closeModal = () => {
    setModal(null);
    setForm({});
    setFormError("");
  };

  const filterList = (list) => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(([, u]) =>
      [u.name, u.email, u.studentId, u.staffId, u.rfidUid, u.department]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  };

  /* ── Create ────────────────────────────────────────────── */

  const handleCreate = async () => {
    setFormError("");
    setSubmitting(true);
    try {
      if (modal === "department") {
        if (!form.name?.trim() || !form.code?.trim())
          throw new AppError("Department name and code are both required.");
        const code = form.code.trim().toUpperCase();
        if (departments[code])
          throw new AppError(`A department with the code ${code} already exists.`);
        await set(ref(db, `/Departments/${code}`), {
          name: form.name.trim(),
          code,
          createdAt: Date.now(),
        });
        showToast(`Department "${form.name.trim()}" created.`);
        closeModal();
        return;
      }

      if (modal === "room") {
        if (!form.roomId?.trim() || !form.roomName?.trim())
          throw new AppError("Room ID and room name are both required.");
        const id = form.roomId.trim().toUpperCase().replace(/\s+/g, "_");
        if (rooms[id])
          throw new AppError(`A room with the ID ${id} already exists.`);
        const capacity = form.capacity ? parseInt(form.capacity, 10) : 0;
        if (form.capacity && (isNaN(capacity) || capacity < 0))
          throw new AppError("Capacity must be a positive number.");
        await set(ref(db, `/Rooms/${id}`), {
          name: form.roomName.trim(),
          department: form.department || "",
          building: form.building?.trim() || "",
          floor: form.floor?.trim() || "",
          capacity,
          createdAt: Date.now(),
        });
        showToast(`Room "${form.roomName.trim()}" created.`);
        closeModal();
        return;
      }

      // ── User accounts ──
      if (!form.name?.trim()) throw new AppError("Full name is required.");
      if (!form.email?.trim()) throw new AppError("Email address is required.");
      if (!form.password) throw new AppError("A password is required.");
      if (form.password.length < 6)
        throw new AppError("Password must be at least 6 characters.");
      if (!form.department) throw new AppError("Please select a department.");

      let studentId = "";
      let rfidUid = "";
      if (modal === "student") {
        studentId = form.studentId?.trim().toUpperCase() || "";
        if (!studentId) throw new AppError("Student ID is required.");
        const clash = students.find(([, u]) => u.studentId === studentId);
        if (clash)
          throw new AppError(
            `Student ID ${studentId} is already used by ${clash[1].name}.`,
          );

        rfidUid = form.rfidUid?.trim().toUpperCase() || "";
        if (rfidUid) {
          const cardClash = userList.find(
            ([, u]) => u.rfidUid?.toUpperCase() === rfidUid,
          );
          if (cardClash)
            throw new AppError(
              `RFID card ${rfidUid} is already assigned to ${cardClash[1].name}.`,
            );
        }
      }

      // The secondary Firebase app creates the account without signing the
      // administrator out of their own session.
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        form.email.trim(),
        form.password,
      );

      const userData = {
        name: form.name.trim(),
        email: form.email.trim(),
        department: form.department,
        role: modal,
        active: true,
        createdAt: Date.now(),
        createdBy: guard.user?.name || "Administrator",
      };

      if (modal === "hod" || modal === "lecturer") {
        userData.staffId = form.staffId?.trim() || "";
        userData.phone = form.phone?.trim() || "";
      }

      if (modal === "student") {
        userData.studentId = studentId;
        userData.year = form.year || "1";
        userData.phone = form.phone?.trim() || "";
        if (rfidUid) userData.rfidUid = rfidUid;
      }

      await set(ref(db, `/Users/${cred.user.uid}`), userData);
      await signOut(secondaryAuth);

      showToast(`Account for "${userData.name}" created.`);
      closeModal();
    } catch (err) {
      setFormError(friendlyError(err, "Could not complete this action."));
    } finally {
      setSubmitting(false);
    }
  };

  /* ── Account actions ───────────────────────────────────── */

  const resetPassword = async (email) => {
    try {
      await sendPasswordResetEmail(auth, email);
      showToast(`Password reset email sent to ${email}.`);
    } catch (err) {
      showToast(friendlyError(err, "Could not send the reset email."), "error");
    }
  };

  const toggleUser = (uid, u) => {
    const nowActive = u.active !== false;
    setConfirm({
      title: nowActive ? "Deactivate account" : "Activate account",
      danger: nowActive,
      confirmLabel: nowActive ? "Deactivate" : "Activate",
      message: nowActive
        ? `${u.name} will be blocked from signing in until reactivated.`
        : `${u.name} will be able to sign in again.`,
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

  const deleteUser = (uid, u) => {
    setConfirm({
      title: "Delete account permanently",
      danger: true,
      confirmLabel: "Delete permanently",
      message: `This removes ${u.name}'s sign-in account, profile and every course enrollment. This cannot be undone.`,
      onConfirm: async () => {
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
          showToast(`Account for "${u.name}" deleted.`);
        } catch (err) {
          showToast(friendlyError(err, "Could not delete the account."), "error");
        }
      },
    });
  };

  const saveRfid = async () => {
    try {
      const value = rfidTarget.value?.trim().toUpperCase();
      if (!value) throw new AppError("Enter the RFID card UID.");
      const clash = userList.find(
        ([uid, u]) =>
          uid !== rfidTarget.uid && u.rfidUid?.toUpperCase() === value,
      );
      if (clash)
        throw new AppError(
          `That card is already assigned to ${clash[1].name}.`,
        );
      await update(ref(db, `/Users/${rfidTarget.uid}`), { rfidUid: value });
      showToast(`RFID card set for ${rfidTarget.name}.`);
      setRfidTarget(null);
    } catch (err) {
      setRfidTarget((t) => ({
        ...t,
        error: friendlyError(err, "Could not save the RFID card."),
      }));
    }
  };

  const deleteDept = (code, d) => {
    const blockers =
      userList.filter(([, u]) => u.department === code).length +
      Object.values(courses).filter((c) => c.department === code).length +
      roomList.filter(([, r]) => r.department === code).length;
    if (blockers > 0) {
      showToast(
        `Cannot delete "${d.name}" — ${blockers} record${blockers !== 1 ? "s" : ""} still reference it.`,
        "error",
      );
      return;
    }
    setConfirm({
      title: "Delete department",
      danger: true,
      confirmLabel: "Delete",
      message: `Delete "${d.name}" (${code})? This cannot be undone.`,
      onConfirm: async () => {
        try {
          await remove(ref(db, `/Departments/${code}`));
          showToast("Department deleted.");
        } catch (err) {
          showToast(
            friendlyError(err, "Could not delete the department."),
            "error",
          );
        }
      },
    });
  };

  const deleteRoom = (id, r) => {
    const used = Object.values(courses).filter((c) => c.roomId === id).length;
    if (used > 0) {
      showToast(
        `Cannot delete "${r.name}" — ${used} course${used !== 1 ? "s use" : " uses"} it.`,
        "error",
      );
      return;
    }
    setConfirm({
      title: "Delete room",
      danger: true,
      confirmLabel: "Delete",
      message: `Delete "${r.name}" (${id})? This cannot be undone.`,
      onConfirm: async () => {
        try {
          await remove(ref(db, `/Rooms/${id}`));
          showToast("Room deleted.");
        } catch (err) {
          showToast(friendlyError(err, "Could not delete the room."), "error");
        }
      },
    });
  };

  /* ── Guard states ──────────────────────────────────────── */

  if (guard.status === "loading") {
    return (
      <LoadingScreen message="Loading dashboard..." color="var(--yellow-dark)" />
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

  /* ── Chart data ────────────────────────────────────────── */

  const deptChartData = deptList.map(([code, d]) => ({
    name: d.code || code,
    Students: students.filter(([, u]) => u.department === code).length,
    Lecturers: lecturers.filter(([, u]) => u.department === code).length,
  }));

  const rolePieData = [
    { name: "Students", value: students.length, color: "#fcf300" },
    { name: "Lecturers", value: lecturers.length, color: "#48cae4" },
    { name: "HODs", value: hods.length, color: "#38b000" },
  ].filter((d) => d.value > 0);

  const activityData = [
    { role: "HODs", list: hods },
    { role: "Lecturers", list: lecturers },
    { role: "Students", list: students },
  ].map(({ role, list }) => ({
    name: role,
    Active: list.filter(([, u]) => u.active !== false).length,
    Inactive: list.filter(([, u]) => u.active === false).length,
  }));

  const recentUsers = [...userList]
    .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0))
    .slice(0, 8);

  /* ── Reusable row ──────────────────────────────────────────
     A plain render function, not a nested component: defining a
     component inside the render would remount every row on each
     keystroke in the search box. */

  const userRow = (uid, u, { showId = false, showRfid = false } = {}) => (
    <tr key={uid}>
      <td>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar
            name={u.name}
            size={32}
            from="var(--cyan)"
            to="var(--cyan-dark)"
          />
          <span style={{ fontWeight: 600 }}>{u.name}</span>
        </div>
      </td>
      <td style={{ color: "var(--text-muted)", fontSize: 13 }}>{u.email}</td>
      {showId && (
        <td>
          <code
            style={{
              fontSize: 12,
              color: "var(--green-dark)",
              background: "var(--green-bg)",
              padding: "2px 8px",
              borderRadius: 4,
            }}
          >
            {u.studentId || u.staffId || "—"}
          </code>
        </td>
      )}
      {showRfid && (
        <td>
          {u.rfidUid ? (
            <code
              style={{
                fontSize: 12,
                color: "var(--cyan-dark)",
                background: "var(--cyan-bg)",
                padding: "2px 8px",
                borderRadius: 4,
              }}
            >
              {u.rfidUid}
            </code>
          ) : (
            <button
              className="btn btn-ghost btn-sm"
              style={{ fontSize: 11, padding: "3px 9px" }}
              onClick={() =>
                setRfidTarget({ uid, name: u.name, value: "", error: "" })
              }
            >
              + Set RFID
            </button>
          )}
        </td>
      )}
      <td>{departments[u.department]?.name || u.department || "—"}</td>
      <td>
        <span
          className={`badge ${u.active !== false ? "badge-green" : "badge-red"}`}
        >
          {u.active !== false ? "Active" : "Inactive"}
        </span>
      </td>
      <td>
        <div className="row-actions">
          <button
            className="btn btn-ghost btn-sm"
            title="Open full profile"
            onClick={() => router.push(`/dashboard/admin/users/${uid}`)}
          >
            <Eye size={13} /> View
          </button>
          <button
            className="btn btn-ghost btn-sm"
            title="Edit details"
            onClick={() => setEditUser({ uid, ...u })}
          >
            <Pencil size={13} />
          </button>
          <button
            className="btn btn-ghost btn-sm"
            title="Send password reset email"
            onClick={() => resetPassword(u.email)}
          >
            <KeyRound size={13} />
          </button>
          <button
            className="btn btn-ghost btn-sm"
            title={u.active !== false ? "Deactivate" : "Activate"}
            onClick={() => toggleUser(uid, u)}
          >
            <Power size={13} />
          </button>
          <button
            className="btn btn-danger btn-sm"
            title="Delete permanently"
            onClick={() => deleteUser(uid, u)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </td>
    </tr>
  );

  const searchablePanels = [
    "hods",
    "lecturers",
    "students",
    "departments",
    "rooms",
  ];
  const createTypeFor = {
    hods: "hod",
    lecturers: "lecturer",
    students: "student",
    departments: "department",
    rooms: "room",
  };

  const topbarActions = searchablePanels.includes(activePanel) ? (
    <>
      <input
        className="form-input"
        style={{ width: 210, padding: "8px 14px", fontSize: 13 }}
        placeholder="Search..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <button
        className="btn btn-primary"
        onClick={() => openModal(createTypeFor[activePanel])}
      >
        + Add New
      </button>
    </>
  ) : null;

  const { title, sub } = PANEL_META[activePanel] || PANEL_META.overview;

  return (
    <DashboardShell
      role="systemAdmin"
      user={guard.user}
      activeId={activePanel}
      title={title}
      subtitle={sub}
      actions={topbarActions}
    >
      <ErrorBanner message={error} onDismiss={clearError} />

      {/* ═══ Overview ═══ */}
      {activePanel === "overview" && (
        <div className="fade-in">
          <StatGrid columns={4}>
            <StatCard
              label="Total HODs"
              value={hods.length}
              Icon={Users}
              color="var(--green)"
              bg="var(--green-bg)"
            />
            <StatCard
              label="Total Lecturers"
              value={lecturers.length}
              Icon={UserCheck}
              color="var(--cyan)"
              bg="var(--cyan-bg)"
            />
            <StatCard
              label="Total Students"
              value={students.length}
              Icon={GraduationCap}
              color="var(--yellow-dark)"
              bg="var(--yellow-bg)"
            />
            <StatCard
              label="Departments"
              value={deptList.length}
              Icon={Building2}
              color="var(--green)"
              bg="var(--green-bg)"
            />
          </StatGrid>

          {alerts.length > 0 && (
            <div
              className="alert alert-warning"
              style={{ marginBottom: 20, alignItems: "center" }}
            >
              <Bell size={16} style={{ flexShrink: 0 }} />
              <span style={{ flex: 1 }}>
                {alerts.length} item{alerts.length !== 1 ? "s" : ""} need
                {alerts.length === 1 ? "s" : ""} your attention.
              </span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => goPanel("alerts")}
              >
                Review
              </button>
            </div>
          )}

          <div className="chart-grid">
            <div className="card" style={{ padding: 20 }}>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  fontSize: 15,
                }}
              >
                Users per Department
              </div>
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginBottom: 16,
                }}
              >
                Students and lecturers broken down by department
              </p>
              {deptChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={210}>
                  <BarChart
                    data={deptChartData}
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
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={CHART_TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Students" fill="#fcf300" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="Lecturers"
                      fill="#48cae4"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <ChartEmpty message="No departments yet" />
              )}
            </div>

            <div className="card" style={{ padding: 20 }}>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  fontSize: 15,
                }}
              >
                User Roles
              </div>
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginBottom: 16,
                }}
              >
                Distribution across all user roles
              </p>
              {rolePieData.length > 0 ? (
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie
                      data={rolePieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={82}
                      dataKey="value"
                      paddingAngle={4}
                      strokeWidth={0}
                    >
                      {rolePieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={CHART_TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <ChartEmpty message="No users yet" />
              )}
            </div>
          </div>

          <div className="card" style={{ padding: 20, marginBottom: 24 }}>
            <div
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: 15,
              }}
            >
              Account Activity
            </div>
            <p
              style={{
                fontSize: 12,
                color: "var(--text-muted)",
                marginBottom: 16,
              }}
            >
              Active versus deactivated accounts for each role
            </p>
            {userList.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={activityData}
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
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={CHART_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Active" fill="#38b000" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Inactive" fill="#e63946" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmpty message="No users yet" />
            )}
          </div>

          <SectionCard
            title="Recently Created Accounts"
            subtitle="The newest accounts added to the system"
            padded={false}
          >
            {recentUsers.length === 0 ? (
              <EmptyState
                Icon={Users}
                title="No users yet"
                message="Start by creating departments, then HOD accounts."
                action={
                  <button
                    className="btn btn-primary"
                    onClick={() => goPanel("departments")}
                  >
                    Create a department
                  </button>
                }
              />
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Department</th>
                      <th>Created</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentUsers.map(([uid, u]) => (
                      <tr
                        key={uid}
                        className="row-link"
                        onClick={() =>
                          router.push(`/dashboard/admin/users/${uid}`)
                        }
                      >
                        <td style={{ fontWeight: 600 }}>{u.name}</td>
                        <td style={{ color: "var(--text-muted)", fontSize: 13 }}>
                          {u.email}
                        </td>
                        <td>
                          <span
                            className={`badge ${ROLE_BADGE[u.role] || "badge-gray"}`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td>
                          {departments[u.department]?.name || u.department || "—"}
                        </td>
                        <td style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          {formatDateTime(u.createdAt)}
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
        </div>
      )}

      {/* ═══ HODs / Lecturers / Students ═══ */}
      {activePanel === "hods" && (
        <div className="card fade-in table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Staff ID</th>
                <th>Department</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filterList(hods).map(([uid, u]) =>
                userRow(uid, u, { showId: true }),
              )}
            </tbody>
          </table>
          {filterList(hods).length === 0 && (
            <EmptyState
              Icon={Users}
              tone="green"
              title={search ? "No matching HODs" : "No HOD accounts yet"}
              message={
                search
                  ? "Try a different search term."
                  : "Create an HOD for each department so courses can be managed."
              }
              action={
                !search && (
                  <button
                    className="btn btn-primary"
                    onClick={() => openModal("hod")}
                  >
                    Create HOD account
                  </button>
                )
              }
            />
          )}
        </div>
      )}

      {activePanel === "lecturers" && (
        <div className="card fade-in table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Staff ID</th>
                <th>Department</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filterList(lecturers).map(([uid, u]) =>
                userRow(uid, u, { showId: true }),
              )}
            </tbody>
          </table>
          {filterList(lecturers).length === 0 && (
            <EmptyState
              Icon={UserCheck}
              title={search ? "No matching lecturers" : "No lecturer accounts yet"}
              message={
                search
                  ? "Try a different search term."
                  : "Lecturers run class sessions and the RFID reader."
              }
              action={
                !search && (
                  <button
                    className="btn btn-primary"
                    onClick={() => openModal("lecturer")}
                  >
                    Create lecturer account
                  </button>
                )
              }
            />
          )}
        </div>
      )}

      {activePanel === "students" && (
        <div className="card fade-in table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Student ID</th>
                <th>RFID Card UID</th>
                <th>Department</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filterList(students).map(([uid, u]) =>
                userRow(uid, u, { showId: true, showRfid: true }),
              )}
            </tbody>
          </table>
          {filterList(students).length === 0 && (
            <EmptyState
              Icon={GraduationCap}
              tone="yellow"
              title={search ? "No matching students" : "No student accounts yet"}
              message={
                search
                  ? "Try a different search term."
                  : "Each student needs a school ID and an RFID card UID to be scanned."
              }
              action={
                !search && (
                  <button
                    className="btn btn-primary"
                    onClick={() => openModal("student")}
                  >
                    Create student account
                  </button>
                )
              }
            />
          )}
        </div>
      )}

      {/* ═══ Departments ═══ */}
      {activePanel === "departments" && (
        <div className="card fade-in table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Department Name</th>
                <th>HOD Assigned</th>
                <th>Lecturers</th>
                <th>Students</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {deptList
                .filter(
                  ([code, d]) =>
                    !search.trim() ||
                    `${code} ${d.name}`
                      .toLowerCase()
                      .includes(search.trim().toLowerCase()),
                )
                .map(([code, d]) => {
                  const hod = hods.find(([, u]) => u.department === code);
                  return (
                    <tr key={code}>
                      <td>
                        <code
                          style={{
                            fontSize: 12,
                            color: "var(--cyan-dark)",
                            background: "var(--cyan-bg)",
                            padding: "2px 8px",
                            borderRadius: 4,
                          }}
                        >
                          {code}
                        </code>
                      </td>
                      <td style={{ fontWeight: 600 }}>{d.name}</td>
                      <td style={{ color: "var(--text-muted)" }}>
                        {hod ? hod[1].name : "Not assigned"}
                      </td>
                      <td>
                        {lecturers.filter(([, u]) => u.department === code).length}
                      </td>
                      <td>
                        {students.filter(([, u]) => u.department === code).length}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              router.push(`/dashboard/admin/departments/${code}`)
                            }
                          >
                            <Eye size={13} /> View
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => deleteDept(code, d)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          {deptList.length === 0 && (
            <EmptyState
              Icon={Building2}
              tone="green"
              title="No departments yet"
              message="Departments come first — every user, course and room belongs to one."
              action={
                <button
                  className="btn btn-primary"
                  onClick={() => openModal("department")}
                >
                  Add a department
                </button>
              }
            />
          )}
        </div>
      )}

      {/* ═══ Rooms ═══ */}
      {activePanel === "rooms" && (
        <div className="card fade-in table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Room ID</th>
                <th>Name</th>
                <th>Department</th>
                <th>Building</th>
                <th>Capacity</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {roomList
                .filter(
                  ([id, r]) =>
                    !search.trim() ||
                    `${id} ${r.name} ${r.building || ""}`
                      .toLowerCase()
                      .includes(search.trim().toLowerCase()),
                )
                .map(([id, r]) => (
                  <tr key={id}>
                    <td>
                      <code
                        style={{
                          fontSize: 12,
                          color: "var(--green-dark)",
                          background: "var(--green-bg)",
                          padding: "2px 8px",
                          borderRadius: 4,
                        }}
                      >
                        {id}
                      </code>
                    </td>
                    <td style={{ fontWeight: 600 }}>{r.name}</td>
                    <td>
                      {departments[r.department]?.name || r.department || "—"}
                    </td>
                    <td style={{ color: "var(--text-muted)" }}>
                      {r.building || "—"}
                    </td>
                    <td>{r.capacity || "—"}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            router.push(`/dashboard/admin/rooms/${id}`)
                          }
                        >
                          <Eye size={13} /> View
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => deleteRoom(id, r)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {roomList.length === 0 && (
            <EmptyState
              Icon={DoorOpen}
              title="No rooms yet"
              message="Add rooms so Heads of Department can schedule courses in them."
              action={
                <button
                  className="btn btn-primary"
                  onClick={() => openModal("room")}
                >
                  Add a room
                </button>
              }
            />
          )}
        </div>
      )}

      {/* ═══ Notifications ═══ */}
      {activePanel === "alerts" && (
        <div className="fade-in">
          {alerts.length === 0 ? (
            <div className="card">
              <EmptyState
                Icon={CheckCircle2}
                tone="green"
                title="Everything looks healthy"
                message="No missing RFID cards, unassigned departments or deactivated accounts to review."
              />
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {alerts.map((a) => (
                <div
                  key={a.key}
                  className="card"
                  style={{
                    padding: "14px 18px",
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    borderLeft: `3px solid ${
                      a.level === "error"
                        ? "var(--danger)"
                        : a.level === "warning"
                          ? "var(--yellow-dark)"
                          : "var(--cyan)"
                    }`,
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background:
                        a.level === "error"
                          ? "var(--danger-bg)"
                          : a.level === "warning"
                            ? "var(--yellow-bg)"
                            : "var(--cyan-bg)",
                    }}
                  >
                    <a.Icon
                      size={17}
                      color={
                        a.level === "error"
                          ? "var(--danger)"
                          : a.level === "warning"
                            ? "var(--yellow-dark)"
                            : "var(--cyan-dark)"
                      }
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{a.title}</div>
                    <div
                      style={{
                        fontSize: 12.5,
                        color: "var(--text-muted)",
                        marginTop: 2,
                      }}
                    >
                      {a.detail}
                    </div>
                  </div>
                  {a.href && (
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ flexShrink: 0 }}
                      onClick={() => router.push(a.href)}
                    >
                      Open
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══ Profile ═══ */}
      {activePanel === "profile" && (
        <div className="fade-in" style={{ maxWidth: 640 }}>
          <div className="card" style={{ padding: 26, marginBottom: 20 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 18,
                marginBottom: 24,
                paddingBottom: 22,
                borderBottom: "1px solid var(--border)",
                flexWrap: "wrap",
              }}
            >
              <Avatar
                name={guard.user.name}
                size={66}
                from="var(--yellow)"
                to="var(--yellow-dark)"
                textColor="#1a1a00"
              />
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 800,
                    fontSize: 20,
                  }}
                >
                  {guard.user.name}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {guard.user.email}
                </div>
                <span
                  className="badge badge-yellow"
                  style={{ marginTop: 8, fontSize: 11 }}
                >
                  System Administrator
                </span>
              </div>
            </div>

            <FieldGrid columns={2}>
              <Field label="Full Name" value={guard.user.name} />
              <Field label="Email Address" value={guard.user.email} />
              <Field label="Role" value="System Administrator" />
              <Field label="Accounts Managed" value={userList.length} />
              <Field label="Departments" value={deptList.length} />
              <Field label="Rooms" value={roomList.length} />
            </FieldGrid>
          </div>

          <SectionCard
            title="Password & Security"
            subtitle="Passwords are changed through an emailed reset link"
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
                <ShieldCheck size={16} />A reset link will be sent to{" "}
                {guard.user.email}.
              </div>
              <button
                className="btn btn-primary"
                onClick={() => resetPassword(guard.user.email)}
              >
                <KeyRound size={14} /> Send reset email
              </button>
            </div>
          </SectionCard>
        </div>
      )}

      {/* ═══ Create modal ═══ */}
      {modal && (
        <Modal
          title={
            {
              hod: "Create HOD Account",
              lecturer: "Create Lecturer Account",
              student: "Create Student Account",
              department: "Add Department",
              room: "Add Room / Classroom",
            }[modal]
          }
          subtitle={
            {
              hod: "Creates a sign-in account that can manage its department.",
              lecturer:
                "Creates a sign-in account that can run sessions and the RFID reader.",
              student:
                "The Student ID keys enrollments; the RFID UID links the physical card.",
              department: "Departments scope every user, course and room.",
              room: "Rooms let Heads of Department schedule where a class meets.",
            }[modal]
          }
          onClose={closeModal}
          maxWidth={modal === "department" ? 460 : 580}
        >
          {formError && (
            <div className="alert alert-error" style={{ marginBottom: 18 }}>
              <AlertTriangle size={15} style={{ flexShrink: 0 }} /> {formError}
            </div>
          )}

          <div className="field-grid field-grid-2">
            {modal === "department" && (
              <>
                <div style={{ gridColumn: "1/-1" }}>
                  <label className="form-label">Department Name *</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Computer Information Systems"
                    value={form.name || ""}
                    onChange={(e) => setF("name", e.target.value)}
                  />
                </div>
                <div style={{ gridColumn: "1/-1" }}>
                  <label className="form-label">Department Code *</label>
                  <input
                    className="form-input"
                    placeholder="e.g. CIS"
                    value={form.code || ""}
                    onChange={(e) => setF("code", e.target.value)}
                    style={{ textTransform: "uppercase" }}
                  />
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--text-muted)",
                      marginTop: 5,
                    }}
                  >
                    The code is permanent — it is the database key for this
                    department.
                  </div>
                </div>
              </>
            )}

            {modal === "room" && (
              <>
                <div>
                  <label className="form-label">Room ID *</label>
                  <input
                    className="form-input"
                    placeholder="e.g. CIS_ROOM_1"
                    value={form.roomId || ""}
                    onChange={(e) => setF("roomId", e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label">Room Name *</label>
                  <input
                    className="form-input"
                    placeholder="e.g. CIS Lab 1"
                    value={form.roomName || ""}
                    onChange={(e) => setF("roomName", e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label">Department</label>
                  <select
                    className="form-select"
                    value={form.department || ""}
                    onChange={(e) => setF("department", e.target.value)}
                  >
                    <option value="">Select Department</option>
                    {deptList.map(([code, d]) => (
                      <option key={code} value={code}>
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
                    placeholder="40"
                    value={form.capacity || ""}
                    onChange={(e) => setF("capacity", e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label">Building</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Block A"
                    value={form.building || ""}
                    onChange={(e) => setF("building", e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label">Floor</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Ground Floor"
                    value={form.floor || ""}
                    onChange={(e) => setF("floor", e.target.value)}
                  />
                </div>
              </>
            )}

            {["hod", "lecturer", "student"].includes(modal) && (
              <>
                <div style={{ gridColumn: "1/-1" }}>
                  <label className="form-label">Full Name *</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Jean Pierre Habimana"
                    value={form.name || ""}
                    onChange={(e) => setF("name", e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label">Email *</label>
                  <input
                    className="form-input"
                    type="email"
                    placeholder="user@ulk.ac.rw"
                    value={form.email || ""}
                    onChange={(e) => setF("email", e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label">Password *</label>
                  <input
                    className="form-input"
                    type="password"
                    placeholder="Minimum 6 characters"
                    value={form.password || ""}
                    onChange={(e) => setF("password", e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label">Department *</label>
                  <select
                    className="form-select"
                    value={form.department || ""}
                    onChange={(e) => setF("department", e.target.value)}
                  >
                    <option value="">Select Department</option>
                    {deptList.map(([code, d]) => (
                      <option key={code} value={code}>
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
                    value={form.phone || ""}
                    onChange={(e) => setF("phone", e.target.value)}
                  />
                </div>

                {(modal === "hod" || modal === "lecturer") && (
                  <div style={{ gridColumn: "1/-1" }}>
                    <label className="form-label">Staff ID</label>
                    <input
                      className="form-input"
                      placeholder="e.g. STF-001"
                      value={form.staffId || ""}
                      onChange={(e) => setF("staffId", e.target.value)}
                    />
                  </div>
                )}

                {modal === "student" && (
                  <>
                    <div>
                      <label className="form-label">Student ID *</label>
                      <input
                        className="form-input"
                        placeholder="e.g. CSC/22/001"
                        value={form.studentId || ""}
                        onChange={(e) => setF("studentId", e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label">Year of Study</label>
                      <select
                        className="form-select"
                        value={form.year || "1"}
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
                      <label className="form-label">
                        RFID Card UID{" "}
                        <span
                          style={{ color: "var(--text-muted)", fontWeight: 400 }}
                        >
                          — optional, can be set later
                        </span>
                      </label>
                      <input
                        className="form-input"
                        placeholder="e.g. A3F20B1C"
                        value={form.rfidUid || ""}
                        onChange={(e) => setF("rfidUid", e.target.value)}
                        style={{ fontFamily: "monospace", letterSpacing: 1 }}
                      />
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          <div style={{ display: "flex", gap: 4, marginTop: 24, marginBottom: 20 }}>
            <div
              style={{
                height: 3,
                flex: 1,
                borderRadius: 99,
                background: "var(--yellow)",
              }}
            />
            <div
              style={{
                height: 3,
                flex: 1,
                borderRadius: 99,
                background: "var(--green)",
              }}
            />
            <div
              style={{
                height: 3,
                flex: 1,
                borderRadius: 99,
                background: "var(--cyan)",
              }}
            />
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            <button
              className="btn btn-ghost"
              style={{ flex: 1 }}
              onClick={closeModal}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 2 }}
              onClick={handleCreate}
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <span className="spinner" /> Creating...
                </>
              ) : (
                "Create →"
              )}
            </button>
          </div>
        </Modal>
      )}

      {/* ═══ Set RFID ═══ */}
      {rfidTarget && (
        <Modal
          title="Assign RFID Card"
          subtitle={`Linking a physical card to ${rfidTarget.name}`}
          onClose={() => setRfidTarget(null)}
          maxWidth={430}
        >
          {rfidTarget.error && (
            <div className="alert alert-error" style={{ marginBottom: 16 }}>
              {rfidTarget.error}
            </div>
          )}
          <p
            style={{
              fontSize: 13,
              color: "var(--text-muted)",
              marginBottom: 18,
              lineHeight: 1.6,
            }}
          >
            Tap the card on the RC522 reader with the Arduino Serial Monitor open
            at 115200 baud, then copy the UID it prints.
          </p>
          <label className="form-label">RFID Card UID</label>
          <input
            className="form-input"
            placeholder="e.g. A3F20B1C"
            value={rfidTarget.value}
            autoFocus
            style={{ fontFamily: "monospace", letterSpacing: 1 }}
            onChange={(e) =>
              setRfidTarget((t) => ({ ...t, value: e.target.value, error: "" }))
            }
            onKeyDown={(e) => e.key === "Enter" && saveRfid()}
          />
          <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
            <button
              className="btn btn-ghost"
              style={{ flex: 1 }}
              onClick={() => setRfidTarget(null)}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 2 }}
              onClick={saveRfid}
            >
              Save RFID Card
            </button>
          </div>
        </Modal>
      )}

      {editUser && (
        <EditUserModal
          user={editUser}
          users={users}
          departments={departments}
          enrollments={enrollments}
          onClose={() => setEditUser(null)}
          onSaved={(msg) => showToast(msg)}
        />
      )}

      <ConfirmDialog dialog={confirm} onClose={() => setConfirm(null)} />
      <Toast toast={toast} />
    </DashboardShell>
  );
}

function ChartEmpty({ message }) {
  return (
    <div
      style={{
        height: 210,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "var(--text-muted)",
        fontSize: 13,
      }}
    >
      {message}
    </div>
  );
}
