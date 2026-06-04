"use client";
import { useState, useEffect } from "react";
import { auth, db, secondaryAuth } from "@/lib/firebase";
import {
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { ref, get, set, update, onValue, remove } from "firebase/database";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  UserCheck,
  GraduationCap,
  Building2,
  DoorOpen,
  LogOut,
  Loader2,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  RefreshCw,
  Trash2,
  Activity,
  BookOpen,
  ChevronDown,
  User,
  KeyRound,
  Bell,
  TrendingUp,
  Eye,
  Menu,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

// ── Sidebar nav items ──────────────────────────────────────
const NAV = [
  { id: "overview", Icon: LayoutDashboard, label: "Dashboard" },
  { id: "hods", Icon: Users, label: "HODs", section: "User Management" },
  { id: "lecturers", Icon: UserCheck, label: "Lecturers" },
  { id: "students", Icon: GraduationCap, label: "Students" },
  {
    id: "departments",
    Icon: Building2,
    label: "Departments",
    section: "System",
  },
  { id: "rooms", Icon: DoorOpen, label: "Rooms" },
];

// ── Role badge colours ─────────────────────────────────────
const ROLE_BADGE = {
  systemAdmin: "badge-cyan",
  hod: "badge-green",
  lecturer: "badge-yellow",
  student: "badge-gray",
};

export default function AdminDashboard() {
  const router = useRouter();

  // Auth
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Data
  const [users, setUsers] = useState({});
  const [departments, setDepartments] = useState({});
  const [rooms, setRooms] = useState({});

  // UI
  const [activePanel, setActivePanel] = useState("overview");
  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null); // "hod"|"lecturer"|"student"|"department"|"room"|null
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");

  // Form state
  const [form, setForm] = useState({});

  // RFID assignment
  const [rfidTarget, setRfidTarget] = useState(null);
  // rfidTarget: { studentUid, name, current }

  // Profile dropdown
  const [showProfile, setShowProfile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // User detail view
  const [viewUser, setViewUser] = useState(null);

  // Confirm dialog
  const [confirmModal, setConfirmModal] = useState(null);
  // { message, danger, onConfirm }
  const askConfirm = (message, onConfirm, danger = true) =>
    setConfirmModal({ message, onConfirm, danger });

  // ── Auth guard ─────────────────────────────────────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push("/");
        return;
      }
      const snap = await get(ref(db, `/Users/${user.uid}`));
      if (!snap.exists() || snap.val().role !== "systemAdmin") {
        router.push("/");
        return;
      }
      setCurrentUser(snap.val());
      setAuthLoading(false);
    });
    return () => unsub();
  }, [router]);

  // ── Real-time data ────────────────────────────────────
  useEffect(() => {
    if (authLoading) return;
    const unsubs = [
      onValue(ref(db, "/Users"), (s) => setUsers(s.val() || {})),
      onValue(ref(db, "/Departments"), (s) => setDepartments(s.val() || {})),
      onValue(ref(db, "/Rooms"), (s) => setRooms(s.val() || {})),
    ];
    return () => unsubs.forEach((u) => u());
  }, [authLoading]);

  // ── Toast helper ──────────────────────────────────────
  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  // ── Derived stats ─────────────────────────────────────
  const userList = Object.entries(users);
  const hods = userList.filter(([, u]) => u.role === "hod");
  const lecturers = userList.filter(([, u]) => u.role === "lecturer");
  const students = userList.filter(([, u]) => u.role === "student");
  const deptList = Object.entries(departments);
  const roomList = Object.entries(rooms);

  // ── Search filter ─────────────────────────────────────
  const filterList = (list) =>
    list.filter(([, u]) =>
      JSON.stringify(u).toLowerCase().includes(search.toLowerCase()),
    );

  // ── Form helpers ──────────────────────────────────────
  const setF = (key, val) => setForm((f) => ({ ...f, [key]: val }));

  const openModal = (type) => {
    setForm({});
    setModal(type);
  };

  const closeModal = () => {
    setModal(null);
    setForm({});
  };

  // ── Create handlers ───────────────────────────────────
  const handleCreate = async () => {
    setSubmitting(true);
    try {
      if (modal === "department") {
        if (!form.name || !form.code)
          throw new Error("Name and code are required.");
        const code = form.code.trim().toUpperCase();
        await set(ref(db, `/Departments/${code}`), {
          name: form.name.trim(),
          code,
          createdAt: Date.now(),
        });
        showToast(`Department "${form.name}" created!`);
        closeModal();
        return;
      }

      if (modal === "room") {
        if (!form.roomId || !form.roomName)
          throw new Error("Room ID and name are required.");
        const id = form.roomId.trim().toUpperCase().replace(/\s+/g, "_");
        await set(ref(db, `/Rooms/${id}`), {
          name: form.roomName.trim(),
          department: form.department || "",
          building: form.building || "",
          floor: form.floor || "",
          capacity: parseInt(form.capacity) || 0,
          createdAt: Date.now(),
        });
        showToast(`Room "${form.roomName}" created!`);
        closeModal();
        return;
      }

      // User creation
      if (!form.name || !form.email || !form.password || !form.department)
        throw new Error("Please fill all required fields.");
      if (form.password.length < 6)
        throw new Error("Password must be at least 6 characters.");

      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        form.email,
        form.password,
      );
      const uid = cred.user.uid;

      const roleMap = { hod: "hod", lecturer: "lecturer", student: "student" };
      const userData = {
        name: form.name.trim(),
        email: form.email.trim(),
        department: form.department,
        role: roleMap[modal],
        active: true,
        createdAt: Date.now(),
        createdBy: currentUser?.name || "Admin",
      };

      if (modal === "hod" || modal === "lecturer") {
        userData.staffId = form.staffId || "";
        userData.phone = form.phone || "";
      }

      if (modal === "student") {
        if (!form.studentId) throw new Error("Student ID is required.");
        userData.studentId = form.studentId.trim().toUpperCase();
        userData.year = form.year || "1";
        if (form.rfidUid) userData.rfidUid = form.rfidUid.trim().toUpperCase();
      }

      await set(ref(db, `/Users/${uid}`), userData);
      showToast(`Account for "${form.name}" created!`);
      closeModal();
    } catch (err) {
      const msgs = {
        "auth/email-already-in-use": "This email is already registered.",
        "auth/invalid-email": "Invalid email address.",
        "auth/weak-password": "Password is too weak.",
      };
      showToast(msgs[err.code] || err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Set RFID UID ─────────────────────────────────────
  const handleSetRfid = async () => {
    if (!rfidTarget || !rfidTarget.value?.trim()) {
      showToast("Enter an RFID UID.", "error");
      return;
    }
    await update(ref(db, `/Users/${rfidTarget.studentUid}`), {
      rfidUid: rfidTarget.value.trim().toUpperCase(),
    });
    showToast(`RFID card set for ${rfidTarget.name}.`);
    setRfidTarget(null);
  };

  // ── Toggle active ─────────────────────────────────────
  const toggleUser = async (uid, current) => {
    await update(ref(db, `/Users/${uid}`), { active: !current });
    showToast(`User ${current ? "deactivated" : "activated"}.`);
  };

  // ── Delete ────────────────────────────────────────────
  const deleteUser = (uid, name) => {
    askConfirm(
      `Delete account for "${name}"? This action cannot be undone.`,
      async () => {
        try {
          // Delete from Firebase Auth via server API route
          const idToken = await auth.currentUser.getIdToken();
          const res = await fetch("/api/delete-user", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ uid }),
          });
          if (!res.ok) {
            const data = await res.json();
            throw new Error(data.error || "Failed to delete Auth account.");
          }
          // Also remove from Realtime Database
          await remove(ref(db, `/Users/${uid}`));
          showToast(`Account for "${name}" deleted.`);
        } catch (err) {
          showToast(err.message, "error");
        }
      },
    );
  };

  const deleteDept = (id) => {
    askConfirm(`Delete department "${id}"?`, async () => {
      await remove(ref(db, `/Departments/${id}`));
      showToast("Department deleted.");
    });
  };

  const deleteRoom = (id) => {
    askConfirm(`Delete room "${id}"?`, async () => {
      await remove(ref(db, `/Rooms/${id}`));
      showToast("Room deleted.");
    });
  };

  // ── Reset password ────────────────────────────────────
  const resetPW = async (email) => {
    await sendPasswordResetEmail(auth, email);
    showToast(`Password reset email sent to ${email}`);
  };

  // ── Logout ────────────────────────────────────────────
  const handleLogout = async () => {
    await signOut(auth);
    router.push("/");
  };

  // ── Loading state ─────────────────────────────────────
  if (authLoading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--bg)",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <Loader2
            size={32}
            color="var(--yellow-dark)"
            style={{
              margin: "0 auto 12px",
              animation: "spin 0.7s linear infinite",
              display: "block",
            }}
          />
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
            Loading dashboard...
          </p>
        </div>
      </div>
    );
  }

  // ── Dept select options ───────────────────────────────
  const deptOptions = deptList.map(([id, d]) => (
    <option key={id} value={id}>
      {d.name}
    </option>
  ));

  // ── Panel title map ───────────────────────────────────
  const panelTitles = {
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
  };

  const { title, sub } = panelTitles[activePanel] || {};

  // ── User row renderer ─────────────────────────────────
  const UserRow = ({ uid, u, showStudentId = false, onSetRfid }) => (
    <tr key={uid}>
      <td>
        <div className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
            style={{ background: "var(--cyan-bg)", color: "var(--cyan-dark)" }}
          >
            {u.name?.[0]?.toUpperCase() || "?"}
          </div>
          <span className="font-medium">{u.name}</span>
        </div>
      </td>
      <td style={{ color: "var(--text-muted)", fontSize: 13 }}>{u.email}</td>
      {showStudentId && (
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
            {onSetRfid ? u.studentId || "—" : u.studentId || u.staffId || "—"}
          </code>
        </td>
      )}
      {onSetRfid && (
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
              style={{ fontSize: 11, padding: "2px 8px" }}
              onClick={onSetRfid}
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
        <div style={{ display: "flex", gap: 6 }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setViewUser({ uid, ...u })}
            title="View profile"
          >
            <Eye size={12} />
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => resetPW(u.email)}
          >
            Reset PW
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => toggleUser(uid, u.active !== false)}
          >
            {u.active !== false ? "Deactivate" : "Activate"}
          </button>
          <button
            className="btn btn-danger btn-sm"
            onClick={() => deleteUser(uid, u.name)}
          >
            Delete
          </button>
        </div>
      </td>
    </tr>
  );

  return (
    <div
      style={{ display: "flex", minHeight: "100vh", background: "var(--bg)" }}
    >
      {/* ── Mobile sidebar overlay ── */}
      <div
        className={`sidebar-overlay ${sidebarOpen ? "active" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* ── Sidebar ── */}
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        {/* Brand */}
        <div
          style={{
            padding: "20px 16px",
            borderBottom: "1px solid var(--sidebar-border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background:
                  "linear-gradient(135deg, var(--yellow), var(--yellow-dark))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <img
                src="/LOGO-ULK.png"
                alt="ULK"
                style={{ width: 36, height: 36, objectFit: "contain" }}
              />
            </div>
            <div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  color: "#fff",
                  fontSize: 13,
                }}
              >
                ULK SSAS
              </div>
              <div style={{ fontSize: 11, color: "var(--sidebar-text)" }}>
                System Administrator
              </div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: "12px 10px", overflowY: "auto" }}>
          {NAV.map((item, i) => (
            <div key={item.id}>
              {item.section && (
                <div className="section-label">{item.section}</div>
              )}
              {i === 0 && <div className="section-label">Overview</div>}
              <button
                className={`sidebar-nav-item ${activePanel === item.id ? "active" : ""}`}
                style={{
                  width: "100%",
                  background: "none",
                  border:
                    activePanel === item.id
                      ? "1px solid rgba(252,243,0,0.20)"
                      : "1px solid transparent",
                  cursor: "pointer",
                }}
                onClick={() => {
                  setActivePanel(item.id);
                  setSearch("");
                  setSidebarOpen(false);
                }}
              >
                <item.Icon size={16} strokeWidth={1.8} />
                <span>{item.label}</span>
              </button>
            </div>
          ))}
        </nav>

        {/* User card */}
        <div
          style={{
            padding: "12px 10px",
            borderTop: "1px solid var(--sidebar-border)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 12px",
              borderRadius: 10,
              background: "rgba(255,255,255,0.04)",
              marginBottom: 8,
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background:
                  "linear-gradient(135deg, var(--yellow), var(--yellow-dark))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: 14,
                color: "#1a1a00",
                flexShrink: 0,
              }}
            >
              {currentUser?.name?.[0]?.toUpperCase() || "A"}
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#fff",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {currentUser?.name || "Admin"}
              </div>
              <div style={{ fontSize: 11, color: "var(--sidebar-text)" }}>
                System Admin
              </div>
            </div>
          </div>
          <button
            className="btn btn-danger btn-full btn-sm"
            style={{ gap: 8 }}
            onClick={handleLogout}
          >
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </aside>

      {/* ── Main content ── */}
      <div className="main-content">
        {/* Topbar */}
        <div
          style={{
            padding: "16px 24px",
            borderBottom: "1px solid var(--border)",
            background: "var(--surface)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            position: "sticky",
            top: 0,
            zIndex: 40,
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              minWidth: 0,
            }}
          >
            <button
              className="hamburger-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle navigation"
            >
              <Menu size={18} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 18,
                  fontWeight: 700,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {title}
              </h1>
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  marginTop: 1,
                }}
              >
                {sub}
              </p>
            </div>
          </div>
          <div
            className="topbar-actions"
            style={{
              display: "flex",
              gap: 12,
              alignItems: "center",
              flexShrink: 0,
            }}
          >
            {/* Profile dropdown */}
            <div style={{ position: "relative" }}>
              <button
                onClick={() => setShowProfile((v) => !v)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  background: showProfile
                    ? "var(--surface-alt)"
                    : "transparent",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: "7px 14px",
                  cursor: "pointer",
                  transition: "background 0.15s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "var(--surface-alt)";
                }}
                onMouseLeave={(e) => {
                  if (!showProfile)
                    e.currentTarget.style.background = "transparent";
                }}
              >
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    background:
                      "linear-gradient(135deg, var(--yellow), var(--yellow-dark))",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: 13,
                    color: "#1a1a00",
                  }}
                >
                  {currentUser?.name?.[0]?.toUpperCase() || "A"}
                </div>
                <div style={{ textAlign: "left" }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: "var(--text)",
                    }}
                  >
                    {currentUser?.name?.split(" ")[0]}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    System Admin
                  </div>
                </div>
                <ChevronDown
                  size={14}
                  color="var(--text-muted)"
                  style={{
                    transform: showProfile ? "rotate(180deg)" : "none",
                    transition: "transform 0.2s",
                  }}
                />
              </button>
              {showProfile && (
                <div
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 6px)",
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    padding: 8,
                    minWidth: 220,
                    boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
                    zIndex: 100,
                  }}
                >
                  <div
                    style={{
                      padding: "8px 12px 12px",
                      borderBottom: "1px solid var(--border)",
                      marginBottom: 6,
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {currentUser?.name}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {currentUser?.email}
                    </div>
                  </div>
                  {[
                    {
                      Icon: User,
                      label: "My Profile",
                      action: () => {
                        openModal("profile");
                        setShowProfile(false);
                      },
                    },
                    {
                      Icon: KeyRound,
                      label: "Change Password",
                      action: async () => {
                        try {
                          await sendPasswordResetEmail(auth, currentUser.email);
                          showToast("Password reset email sent!");
                        } catch {
                          showToast("Failed to send reset email", "error");
                        }
                        setShowProfile(false);
                      },
                    },
                    {
                      Icon: Bell,
                      label: "Notifications",
                      action: () => setShowProfile(false),
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      onClick={item.action}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "9px 12px",
                        borderRadius: 8,
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        color: "var(--text)",
                        fontSize: 13,
                        textAlign: "left",
                        transition: "background 0.15s",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "var(--surface-alt)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                      }}
                    >
                      <item.Icon size={14} color="var(--text-muted)" />
                      {item.label}
                    </button>
                  ))}
                  <div
                    style={{
                      borderTop: "1px solid var(--border)",
                      marginTop: 6,
                      paddingTop: 6,
                    }}
                  >
                    <button
                      onClick={() => {
                        signOut(auth);
                        router.push("/");
                      }}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "9px 12px",
                        borderRadius: 8,
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        color: "var(--danger)",
                        fontSize: 13,
                        textAlign: "left",
                        transition: "background 0.15s",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "var(--danger-bg)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                      }}
                    >
                      <LogOut size={14} />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
            {["hods", "lecturers", "students", "departments", "rooms"].includes(
              activePanel,
            ) && (
              <>
                <input
                  className="form-input"
                  style={{ width: 220, padding: "8px 14px", fontSize: 13 }}
                  placeholder="Search..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button
                  className="btn btn-primary"
                  onClick={() =>
                    openModal(
                      activePanel === "hods"
                        ? "hod"
                        : activePanel === "lecturers"
                          ? "lecturer"
                          : activePanel === "students"
                            ? "student"
                            : activePanel === "departments"
                              ? "department"
                              : "room",
                    )
                  }
                >
                  + Add New
                </button>
              </>
            )}
          </div>
        </div>

        {/* Content */}
        <div style={{ padding: 32, flex: 1 }}>
          {/* ── Overview ── */}
          {activePanel === "overview" && (
            <div className="fade-in">
              {/* Stats */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4,1fr)",
                  gap: 16,
                  marginBottom: 32,
                }}
              >
                {[
                  {
                    label: "Total HODs",
                    value: hods.length,
                    Icon: Users,
                    color: "var(--green)",
                    bg: "var(--green-bg)",
                  },
                  {
                    label: "Total Lecturers",
                    value: lecturers.length,
                    Icon: UserCheck,
                    color: "var(--cyan)",
                    bg: "var(--cyan-bg)",
                  },
                  {
                    label: "Total Students",
                    value: students.length,
                    Icon: GraduationCap,
                    color: "var(--yellow-dark)",
                    bg: "var(--yellow-bg)",
                  },
                  {
                    label: "Departments",
                    value: deptList.length,
                    Icon: Building2,
                    color: "var(--green)",
                    bg: "var(--green-bg)",
                  },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="stat-card"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted)",
                          fontWeight: 600,
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                        }}
                      >
                        {s.label}
                      </span>
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 9,
                          background: s.bg,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <s.Icon size={16} color={s.color} strokeWidth={2} />
                      </div>
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: 34,
                        fontWeight: 800,
                        color: s.color,
                        lineHeight: 1,
                      }}
                    >
                      {s.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* ── Overview Charts ── */}
              {(() => {
                const deptChartData = deptList.map(([id, d]) => ({
                  name: d.code || d.name.slice(0, 10),
                  students: students.filter(
                    (u) => u.department === (d.code || d.name),
                  ).length,
                  lecturers: lecturers.filter(
                    (u) => u.department === (d.code || d.name),
                  ).length,
                }));
                const rolePieData = [
                  {
                    name: "Students",
                    value: students.length,
                    color: "#fcf300",
                  },
                  {
                    name: "Lecturers",
                    value: lecturers.length,
                    color: "#48cae4",
                  },
                  { name: "HODs", value: hods.length, color: "#38b000" },
                ].filter((d) => d.value > 0);
                return (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "3fr 2fr",
                      gap: 16,
                      marginBottom: 32,
                    }}
                  >
                    <div className="card" style={{ padding: 20 }}>
                      <div
                        style={{
                          fontFamily: "var(--font-display)",
                          fontWeight: 700,
                          fontSize: 15,
                          marginBottom: 2,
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
                        Students and lecturers breakdown by department
                      </p>
                      {deptChartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height={200}>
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
                              tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              contentStyle={{
                                background: "var(--surface)",
                                border: "1px solid var(--border)",
                                borderRadius: 8,
                                fontSize: 12,
                                color: "var(--text)",
                              }}
                              cursor={{ fill: "rgba(255,255,255,0.03)" }}
                            />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Bar
                              dataKey="students"
                              name="Students"
                              fill="#fcf300"
                              radius={[4, 4, 0, 0]}
                            />
                            <Bar
                              dataKey="lecturers"
                              name="Lecturers"
                              fill="#48cae4"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div
                          style={{
                            height: 200,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "var(--text-muted)",
                            fontSize: 13,
                          }}
                        >
                          No departments yet
                        </div>
                      )}
                    </div>
                    <div className="card" style={{ padding: 20 }}>
                      <div
                        style={{
                          fontFamily: "var(--font-display)",
                          fontWeight: 700,
                          fontSize: 15,
                          marginBottom: 2,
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
                        <ResponsiveContainer width="100%" height={200}>
                          <PieChart>
                            <Pie
                              data={rolePieData}
                              cx="50%"
                              cy="50%"
                              innerRadius={52}
                              outerRadius={80}
                              dataKey="value"
                              paddingAngle={4}
                              strokeWidth={0}
                            >
                              {rolePieData.map((entry, i) => (
                                <Cell key={i} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                background: "var(--surface)",
                                border: "1px solid var(--border)",
                                borderRadius: 8,
                                fontSize: 12,
                              }}
                            />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : (
                        <div
                          style={{
                            height: 200,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "var(--text-muted)",
                            fontSize: 13,
                          }}
                        >
                          No users yet
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Recent users table */}
              <div className="card">
                <div
                  style={{
                    padding: "18px 24px",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  <h3
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: 16,
                      fontWeight: 700,
                    }}
                  >
                    Recent Users
                  </h3>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Department</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userList.slice(0, 10).map(([uid, u]) => (
                        <tr key={uid}>
                          <td className="font-medium">{u.name}</td>
                          <td
                            style={{ color: "var(--text-muted)", fontSize: 13 }}
                          >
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
                            {departments[u.department]?.name ||
                              u.department ||
                              "—"}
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
                      {userList.length === 0 && (
                        <tr>
                          <td
                            colSpan={5}
                            style={{
                              textAlign: "center",
                              padding: 48,
                              color: "var(--text-muted)",
                            }}
                          >
                            No users yet. Start by creating departments and HOD
                            accounts.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── HODs ── */}
          {activePanel === "hods" && (
            <div className="card fade-in" style={{ overflowX: "auto" }}>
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
                  {filterList(hods).map(([uid, u]) => (
                    <UserRow key={uid} uid={uid} u={u} showStudentId />
                  ))}
                  {filterList(hods).length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        style={{
                          textAlign: "center",
                          padding: 48,
                          color: "var(--text-muted)",
                        }}
                      >
                        No HODs found. Click &quot;Add New&quot; to create one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ── Lecturers ── */}
          {activePanel === "lecturers" && (
            <div className="card fade-in" style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filterList(lecturers).map(([uid, u]) => (
                    <UserRow key={uid} uid={uid} u={u} />
                  ))}
                  {filterList(lecturers).length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        style={{
                          textAlign: "center",
                          padding: 48,
                          color: "var(--text-muted)",
                        }}
                      >
                        No lecturers found. Click &quot;Add New&quot; to create
                        one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ── Students ── */}
          {activePanel === "students" && (
            <div className="card fade-in" style={{ overflowX: "auto" }}>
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
                  {filterList(students).map(([uid, u]) => (
                    <UserRow
                      key={uid}
                      uid={uid}
                      u={u}
                      showStudentId
                      onSetRfid={() =>
                        setRfidTarget({
                          studentUid: uid,
                          name: u.name,
                          value: u.rfidUid || "",
                        })
                      }
                    />
                  ))}
                  {filterList(students).length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        style={{
                          textAlign: "center",
                          padding: 48,
                          color: "var(--text-muted)",
                        }}
                      >
                        No students found. Click &quot;Add New&quot; to create
                        one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ── Departments ── */}
          {activePanel === "departments" && (
            <div className="card fade-in" style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Department Name</th>
                    <th>HOD Assigned</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {deptList.map(([id, d]) => (
                    <tr key={id}>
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
                          {id}
                        </code>
                      </td>
                      <td className="font-medium">{d.name}</td>
                      <td style={{ color: "var(--text-muted)" }}>
                        {d.hodName || "Not assigned"}
                      </td>
                      <td>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => deleteDept(id)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                  {deptList.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        style={{
                          textAlign: "center",
                          padding: 48,
                          color: "var(--text-muted)",
                        }}
                      >
                        No departments yet. Create one first before adding
                        users.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ── Rooms ── */}
          {activePanel === "rooms" && (
            <div className="card fade-in" style={{ overflowX: "auto" }}>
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
                  {roomList.map(([id, r]) => (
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
                      <td className="font-medium">{r.name}</td>
                      <td>
                        {departments[r.department]?.name || r.department || "—"}
                      </td>
                      <td style={{ color: "var(--text-muted)" }}>
                        {r.building || "—"}
                      </td>
                      <td>{r.capacity || "—"}</td>
                      <td>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => deleteRoom(id)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                  {roomList.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        style={{
                          textAlign: "center",
                          padding: 48,
                          color: "var(--text-muted)",
                        }}
                      >
                        No rooms yet. Add rooms so RFID readers can be assigned.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ── Create Modal ── */}
      {modal && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div className="modal">
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 20,
                fontWeight: 700,
                marginBottom: 4,
              }}
            >
              {modal === "hod" && "Create HOD Account"}
              {modal === "lecturer" && "Create Lecturer Account"}
              {modal === "student" && "Create Student Account"}
              {modal === "department" && "Add Department"}
              {modal === "room" && "Add Room / Classroom"}
            </h3>
            <p
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                marginBottom: 24,
              }}
            >
              {modal === "student" &&
                "Student ID must match their RFID card UID"}
              {modal === "department" && "Add a new department to the system"}
              {modal === "room" &&
                "Add a room that RFID readers can be assigned to"}
              {(modal === "hod" || modal === "lecturer") &&
                "This will create a Firebase login for the user"}
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 16,
              }}
            >
              {/* Department form */}
              {modal === "department" && (
                <>
                  <div className="form-group" style={{ gridColumn: "1/-1" }}>
                    <label className="form-label">Department Name *</label>
                    <input
                      className="form-input"
                      placeholder="e.g. Computer Information Systems"
                      value={form.name || ""}
                      onChange={(e) => setF("name", e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ gridColumn: "1/-1" }}>
                    <label className="form-label">Department Code *</label>
                    <input
                      className="form-input"
                      placeholder="e.g. CIS"
                      value={form.code || ""}
                      onChange={(e) => setF("code", e.target.value)}
                    />
                  </div>
                </>
              )}

              {/* Room form */}
              {modal === "room" && (
                <>
                  <div className="form-group">
                    <label className="form-label">Room ID *</label>
                    <input
                      className="form-input"
                      placeholder="e.g. CIS_ROOM_1"
                      value={form.roomId || ""}
                      onChange={(e) => setF("roomId", e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Room Name *</label>
                    <input
                      className="form-input"
                      placeholder="e.g. CIS Lab 1"
                      value={form.roomName || ""}
                      onChange={(e) => setF("roomName", e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Department</label>
                    <select
                      className="form-select"
                      value={form.department || ""}
                      onChange={(e) => setF("department", e.target.value)}
                    >
                      <option value="">Select Department</option>
                      {deptOptions}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Building</label>
                    <input
                      className="form-input"
                      placeholder="e.g. Block A"
                      value={form.building || ""}
                      onChange={(e) => setF("building", e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Floor</label>
                    <input
                      className="form-input"
                      placeholder="e.g. Ground Floor"
                      value={form.floor || ""}
                      onChange={(e) => setF("floor", e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Capacity</label>
                    <input
                      className="form-input"
                      type="number"
                      placeholder="40"
                      value={form.capacity || ""}
                      onChange={(e) => setF("capacity", e.target.value)}
                    />
                  </div>
                </>
              )}

              {/* User forms (hod / lecturer / student) */}
              {["hod", "lecturer", "student"].includes(modal) && (
                <>
                  <div className="form-group" style={{ gridColumn: "1/-1" }}>
                    <label className="form-label">Full Name *</label>
                    <input
                      className="form-input"
                      placeholder="e.g. John Doe"
                      value={form.name || ""}
                      onChange={(e) => setF("name", e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Email *</label>
                    <input
                      className="form-input"
                      type="email"
                      placeholder="user@school.edu"
                      value={form.email || ""}
                      onChange={(e) => setF("email", e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Password *</label>
                    <input
                      className="form-input"
                      type="password"
                      placeholder="Min 6 characters"
                      value={form.password || ""}
                      onChange={(e) => setF("password", e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Department *</label>
                    <select
                      className="form-select"
                      value={form.department || ""}
                      onChange={(e) => setF("department", e.target.value)}
                    >
                      <option value="">Select Department</option>
                      {deptOptions}
                    </select>
                  </div>

                  {/* HOD / Lecturer extra fields */}
                  {(modal === "hod" || modal === "lecturer") && (
                    <>
                      <div className="form-group">
                        <label className="form-label">Staff ID</label>
                        <input
                          className="form-input"
                          placeholder="e.g. HOD001"
                          value={form.staffId || ""}
                          onChange={(e) => setF("staffId", e.target.value)}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Phone (optional)</label>
                        <input
                          className="form-input"
                          placeholder="+250..."
                          value={form.phone || ""}
                          onChange={(e) => setF("phone", e.target.value)}
                        />
                      </div>
                    </>
                  )}

                  {/* Student extra fields */}
                  {modal === "student" && (
                    <>
                      <div className="form-group">
                        <label className="form-label">Student ID *</label>
                        <input
                          className="form-input"
                          placeholder="e.g. CSC/19/0042"
                          value={form.studentId || ""}
                          onChange={(e) => setF("studentId", e.target.value)}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">
                          RFID Card UID{" "}
                          <span
                            style={{
                              color: "var(--text-muted)",
                              fontWeight: 400,
                            }}
                          >
                            — optional, can be set later
                          </span>
                        </label>
                        <input
                          className="form-input"
                          placeholder="e.g. A3F20B1C (get from Serial Monitor)"
                          value={form.rfidUid || ""}
                          onChange={(e) => setF("rfidUid", e.target.value)}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Year of Study</label>
                        <select
                          className="form-select"
                          value={form.year || "1"}
                          onChange={(e) => setF("year", e.target.value)}
                        >
                          <option value="1">Year 1</option>
                          <option value="2">Year 2</option>
                          <option value="3">Year 3</option>
                          <option value="4">Year 4</option>
                        </select>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            {/* Accent bar */}
            <div
              style={{
                display: "flex",
                gap: 4,
                marginTop: 24,
                marginBottom: 20,
              }}
            >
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
                className="btn btn-ghost flex-1"
                onClick={closeModal}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={handleCreate}
                disabled={submitting}
                style={{ flex: 2 }}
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
          </div>
        </div>
      )}

      {/* ── Set RFID Modal ── */}
      {rfidTarget && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setRfidTarget(null)}
        >
          <div className="modal" style={{ maxWidth: 400 }}>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 18,
                fontWeight: 700,
                marginBottom: 4,
              }}
            >
              Set RFID Card
            </h3>
            <p
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                marginBottom: 20,
              }}
            >
              Student: <strong>{rfidTarget.name}</strong>
              <br />
              Tap the card on the RFID reader with Serial Monitor open at 115200
              baud to get the UID, then enter it below.
            </p>
            <div className="form-group" style={{ marginBottom: 20 }}>
              <label className="form-label">RFID Card UID</label>
              <input
                className="form-input"
                placeholder="e.g. A3F20B1C"
                value={rfidTarget.value}
                onChange={(e) =>
                  setRfidTarget((t) => ({ ...t, value: e.target.value }))
                }
              />
            </div>
            <div style={{ display: "flex", gap: 12 }}>
              <button
                className="btn btn-ghost"
                onClick={() => setRfidTarget(null)}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={handleSetRfid}
                style={{ flex: 2 }}
              >
                Save RFID
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Toast ── */}
      {toast && (
        <div
          className={`toast toast-${toast.type}`}
          style={{ display: "flex", alignItems: "center", gap: 10 }}
        >
          {toast.type === "success" ? (
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
          ) : (
            <XCircle size={16} style={{ flexShrink: 0 }} />
          )}
          {toast.msg}
        </div>
      )}

      {/* ── Admin Profile Modal ── */}
      {modal === "profile" && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div className="modal" style={{ maxWidth: 520 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 24,
              }}
            >
              <h3
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 20,
                  fontWeight: 700,
                }}
              >
                System Administrator Profile
              </h3>
              <button className="btn btn-ghost btn-sm" onClick={closeModal}>
                ✕
              </button>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: 16,
                background: "var(--surface-alt)",
                borderRadius: 12,
                marginBottom: 24,
              }}
            >
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  background:
                    "linear-gradient(135deg, var(--yellow), var(--yellow-dark))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: 24,
                  color: "#1a1a00",
                  flexShrink: 0,
                }}
              >
                {currentUser?.name?.[0]?.toUpperCase() || "A"}
              </div>
              <div>
                <div
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 18,
                  }}
                >
                  {currentUser?.name}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {currentUser?.email}
                </div>
                <span
                  className="badge badge-yellow"
                  style={{ marginTop: 6, fontSize: 11 }}
                >
                  System Administrator
                </span>
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
                marginBottom: 24,
              }}
            >
              {[
                { label: "Full Name", value: currentUser?.name },
                { label: "Email Address", value: currentUser?.email },
                { label: "Role", value: "System Administrator" },
                { label: "Total Users Managed", value: userList.length },
                { label: "Total HODs", value: hods.length },
                { label: "Total Departments", value: deptList.length },
              ].map((d) => (
                <div
                  key={d.label}
                  style={{
                    padding: "12px 14px",
                    background: "var(--surface-alt)",
                    borderRadius: 9,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--text-muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      marginBottom: 4,
                    }}
                  >
                    {d.label}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    {d.value ?? "—"}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 12 }}>
              <button
                className="btn btn-ghost"
                onClick={closeModal}
                style={{ flex: 1 }}
              >
                Close
              </button>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  try {
                    await sendPasswordResetEmail(auth, currentUser.email);
                    showToast("Password reset email sent!");
                  } catch {
                    showToast("Failed to send reset email", "error");
                  }
                  closeModal();
                }}
                style={{ flex: 1 }}
              >
                <KeyRound size={14} /> Change Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── User Detail Modal ── */}
      {viewUser && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setViewUser(null)}
        >
          <div className="modal" style={{ maxWidth: 520 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 20,
              }}
            >
              <h3
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 18,
                  fontWeight: 700,
                }}
              >
                User Profile
              </h3>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setViewUser(null)}
              >
                ✕
              </button>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: 16,
                background: "var(--surface-alt)",
                borderRadius: 12,
                marginBottom: 20,
              }}
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: "50%",
                  background:
                    "linear-gradient(135deg, var(--cyan), var(--cyan-dark))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: 20,
                  color: "#fff",
                }}
              >
                {viewUser.name?.[0]?.toUpperCase() || "?"}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  {viewUser.name}
                </div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  {viewUser.email}
                </div>
                <span
                  className={`badge ${ROLE_BADGE[viewUser.role] || "badge-gray"}`}
                  style={{ marginTop: 6, fontSize: 11 }}
                >
                  {viewUser.role}
                </span>
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
              }}
            >
              {[
                {
                  label: "Department",
                  value:
                    departments[viewUser.department]?.name ||
                    viewUser.department ||
                    "—",
                },
                {
                  label: "Staff / Student ID",
                  value: viewUser.staffId || viewUser.studentId || "—",
                },
                {
                  label: "RFID Card UID",
                  value: viewUser.rfidUid || "Not assigned",
                },
                { label: "Year", value: viewUser.year || "—" },
                {
                  label: "Account Status",
                  value: viewUser.active !== false ? "Active" : "Inactive",
                },
                { label: "Phone", value: viewUser.phone || "—" },
              ].map((d) => (
                <div
                  key={d.label}
                  style={{
                    padding: "10px 12px",
                    background: "var(--surface-alt)",
                    borderRadius: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--text-muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      marginBottom: 3,
                    }}
                  >
                    {d.label}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{d.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* ── Confirm Modal ── */}
      {confirmModal && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setConfirmModal(null)}
        >
          <div className="modal" style={{ maxWidth: 420 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                marginBottom: 20,
              }}
            >
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  background: confirmModal.danger
                    ? "var(--danger-bg)"
                    : "var(--cyan-bg)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Trash2
                  size={18}
                  color={confirmModal.danger ? "var(--danger)" : "var(--cyan)"}
                />
              </div>
              <div>
                <h3
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 17,
                    fontWeight: 700,
                    margin: 0,
                  }}
                >
                  Confirm Action
                </h3>
                <p
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    marginTop: 4,
                    marginBottom: 0,
                  }}
                >
                  {confirmModal.message}
                </p>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => setConfirmModal(null)}
              >
                Cancel
              </button>
              <button
                className={`btn ${confirmModal.danger ? "btn-danger" : "btn-primary"}`}
                style={{ flex: 1 }}
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
