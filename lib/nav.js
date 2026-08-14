/**
 * Sidebar navigation shared by the dashboards and by every detail page.
 *
 * Detail pages live on their own routes, so their sidebar links point back to
 * the dashboard with `?panel=<id>`; each dashboard reads that query string on
 * mount and opens the matching panel.
 */

import {
  LayoutDashboard,
  Users,
  UserCheck,
  GraduationCap,
  Building2,
  DoorOpen,
  Bell,
  BookOpen,
  BarChart3,
  Radio,
  History,
  PlusCircle,
  User,
} from "lucide-react";

export const ROLE_META = {
  systemAdmin: {
    home: "/dashboard/admin",
    label: "System Administrator",
    accent: "var(--yellow)",
    accentDark: "var(--yellow-dark)",
    avatarText: "#1a1a00",
  },
  hod: {
    home: "/dashboard/hod",
    label: "Head of Department",
    accent: "var(--green)",
    accentDark: "var(--green-dark)",
    avatarText: "#ffffff",
  },
  lecturer: {
    home: "/dashboard/lecturer",
    label: "Lecturer",
    accent: "var(--cyan)",
    accentDark: "var(--cyan-dark)",
    avatarText: "#ffffff",
  },
  student: {
    home: "/dashboard/student",
    label: "Student",
    accent: "var(--cyan)",
    accentDark: "var(--cyan-dark)",
    avatarText: "#ffffff",
  },
};

export const ADMIN_NAV = [
  { id: "overview", Icon: LayoutDashboard, label: "Dashboard" },
  { id: "hods", Icon: Users, label: "HODs", section: "User Management" },
  { id: "lecturers", Icon: UserCheck, label: "Lecturers" },
  { id: "students", Icon: GraduationCap, label: "Students" },
  { id: "departments", Icon: Building2, label: "Departments", section: "System" },
  { id: "rooms", Icon: DoorOpen, label: "Rooms" },
  { id: "alerts", Icon: Bell, label: "Notifications" },
];

export const HOD_NAV = [
  { id: "overview", Icon: LayoutDashboard, label: "Dashboard" },
  { id: "courses", Icon: BookOpen, label: "Courses", section: "Academic" },
  { id: "lecturers", Icon: UserCheck, label: "Lecturers" },
  { id: "students", Icon: GraduationCap, label: "Students" },
  { id: "reports", Icon: BarChart3, label: "Reports", section: "Analytics" },
  { id: "alerts", Icon: Bell, label: "Notifications" },
];

export const LECTURER_NAV = [
  { id: "overview", Icon: LayoutDashboard, label: "Dashboard" },
  { id: "courses", Icon: BookOpen, label: "My Courses", section: "Teaching" },
  { id: "attendance", Icon: Radio, label: "Take Attendance" },
  { id: "reports", Icon: BarChart3, label: "Reports", section: "Analytics" },
  { id: "history", Icon: History, label: "Attendance History" },
];

export const STUDENT_NAV = [
  { id: "overview", Icon: LayoutDashboard, label: "Dashboard" },
  { id: "courses", Icon: BookOpen, label: "My Courses", section: "Academic" },
  { id: "enroll", Icon: PlusCircle, label: "Enroll in Course" },
  { id: "profile", Icon: User, label: "My Profile", section: "Account" },
];

export const NAV_BY_ROLE = {
  systemAdmin: ADMIN_NAV,
  hod: HOD_NAV,
  lecturer: LECTURER_NAV,
  student: STUDENT_NAV,
};

/**
 * Reads `?panel=` once, on mount. Deliberately avoids `useSearchParams()` so
 * these fully client-rendered dashboards do not need a Suspense boundary.
 */
export function readPanelFromUrl(validIds) {
  if (typeof window === "undefined") return null;
  const panel = new URLSearchParams(window.location.search).get("panel");
  return panel && validIds.includes(panel) ? panel : null;
}
