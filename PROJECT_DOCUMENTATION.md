# ULK Smart Student Attendance System (ULK SSAS)

## Comprehensive Project Documentation & AI Prompt Context

### For Final Year Academic Project Report Generation

---

> **How to use this document**: Paste the entire contents of this file as context into any AI (ChatGPT, Claude, Gemini, etc.) and then ask it to generate specific chapters of your report. The AI will have complete, accurate context to produce professional academic documentation.

---

## PART 1 — PROJECT OVERVIEW

### Project Title

**ULK Smart Student Attendance System (ULK SSAS)**

### Institution

Université Libre de Kigali (ULK)

### Project Category

Final Year Project — Computer Science / Information Technology

### Problem Statement

Traditional manual attendance systems in universities suffer from multiple critical weaknesses: they are time-consuming (taking 10–15 minutes per class), prone to proxy attendance (students signing for absent friends), produce paper records vulnerable to loss or manipulation, and provide no real-time visibility into attendance trends. ULK SSAS solves all of these problems by automating attendance tracking using RFID technology, a web-based dashboard, and real-time Firebase integration.

### Project Summary

ULK SSAS is a full-stack web application that automates student attendance tracking using RFID cards and an ESP8266 microcontroller paired with an RC522 RFID reader module. Lecturers tap a button to start a class session, students scan their RFID-enabled student identity cards at the reader, and the system instantly records presence in a cloud database. Real-time dashboards for administrators, Heads of Department (HODs), lecturers, and students provide instant visibility into attendance rates, course eligibility status, and departmental analytics.

### Core Objectives

1. Eliminate proxy attendance through hardware-based RFID card scanning
2. Automate attendance calculation across the full course duration
3. Provide real-time analytics and eligibility notifications to all stakeholders
4. Reduce lecturer administrative workload from manual register management
5. Create a role-segregated, secure multi-user web platform

---

## PART 2 — TECHNICAL ARCHITECTURE

### 2.1 Technology Stack

| Layer                | Technology                   | Version | Purpose                        |
| -------------------- | ---------------------------- | ------- | ------------------------------ |
| Frontend Framework   | Next.js (App Router)         | 16.2.6  | SSR/CSR hybrid React framework |
| UI Library           | React                        | 19.2.4  | Component-based UI rendering   |
| Language             | JavaScript (JSX)             | ES2022+ | Application logic              |
| Styling              | Tailwind CSS + Inline Styles | 4.x     | Responsive layout and theming  |
| Icons                | lucide-react                 | 1.17.0  | Professional icon library      |
| Charts               | Recharts                     | 3.x     | Real-time data visualization   |
| Database             | Firebase Realtime Database   | v12     | Cloud NoSQL real-time sync     |
| Authentication       | Firebase Auth                | v12     | User identity and sessions     |
| Server-side Auth     | Firebase Admin SDK           | v13     | Privileged server operations   |
| API Routes           | Next.js App Router API       | 16.2.6  | Server-side endpoints          |
| Package Manager      | npm                          | 10.x    | Dependency management          |
| Hardware             | ESP8266 NodeMCU              | v3      | Wi-Fi microcontroller          |
| RFID Reader          | RC522 (MFRC522)              | —       | 13.56 MHz RFID/NFC reader      |
| Serial Communication | Web Serial API (Chrome)      | —       | Browser ↔ hardware bridge      |
| Hosting Target       | Vercel / Node.js Server      | —       | Production deployment          |

### 2.2 System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌───────────┐  │
│  │   Admin     │  │    HOD      │  │  Lecturer   │  │  Student  │  │
│  │  Dashboard  │  │  Dashboard  │  │  Dashboard  │  │ Dashboard │  │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └─────┬─────┘  │
│         └────────────────┴────────────┬───┘               │         │
│                                       │  Web Serial API    │         │
│                                  ┌────┴────┐               │         │
│                                  │  RFID   │               │         │
│                                  │ Reader  │               │         │
│                                  │  USB    │               │         │
│                                  └────┬────┘               │         │
└───────────────────────────────────────┼───────────────────────────────┘
                                        │
                          ┌─────────────▼──────────────┐
                          │      ESP8266 + RC522        │
                          │  (RFID Scanning Hardware)   │
                          │  Sends: "UID:XXXXXXXXXX\n"  │
                          └────────────────────────────┘
                                        │ Serial (115200 baud)
┌───────────────────────────────────────▼───────────────────────────────┐
│                         FIREBASE BACKEND                               │
│  ┌────────────────────┐     ┌──────────────────────────────────────┐  │
│  │   Firebase Auth    │     │     Firebase Realtime Database       │  │
│  │  - Email/Password  │     │  /Users/{uid}                        │  │
│  │  - Role-based      │     │  /Courses/{courseId}                 │  │
│  │  - Session tokens  │     │  /Enrollments/{courseId}/{studentId} │  │
│  └────────────────────┘     │  /ClassSessions/{courseId}/{sesId}   │  │
│                             │  /Attendance/{cId}/{sesId}/{stuId}   │  │
│  ┌────────────────────┐     │  /Departments/{deptId}               │  │
│  │  Firebase Admin    │     │  /Rooms/{roomId}                     │  │
│  │  (Server-side)     │     └──────────────────────────────────────┘  │
│  │  - Delete Auth     │                                               │
│  │    accounts        │                                               │
│  └────────────────────┘                                               │
└───────────────────────────────────────────────────────────────────────┘
                                        │
┌───────────────────────────────────────▼───────────────────────────────┐
│                      NEXT.JS API ROUTES                                │
│  POST /api/delete-user  →  Firebase Admin SDK  →  Delete Auth account │
└───────────────────────────────────────────────────────────────────────┘
```

### 2.3 Firebase Database Schema

#### /Users/{uid}

```json
{
  "name": "Jean Pierre Habimana",
  "email": "jp.habimana@ulk.ac.rw",
  "role": "lecturer", // "systemAdmin" | "hod" | "lecturer" | "student"
  "department": "CS",
  "active": true,
  "staffId": "STF-001", // for hod/lecturer only
  "studentId": "CSC/22/001", // for student only — school ID used as enrollment key
  "rfidUid": "A1B2C3D4", // for student only — hex UID of RFID card
  "year": "3", // for student only
  "phone": "+250788000000",
  "createdAt": 1717200000000,
  "createdBy": "Admin Name"
}
```

#### /Courses/{courseId}

```json
{
  "courseName": "Introduction to Programming",
  "courseCode": "CS101",
  "assignedLecturer": "uid_of_lecturer",
  "department": "CS",
  "status": "active", // "pending" | "active" | "ended"
  "enrollmentKey": "ABC123",
  "startDate": "2025-09-01",
  "endDate": "2025-12-15",
  "days": ["Monday", "Wednesday"],
  "startTime": "08:00",
  "endTime": "10:00",
  "classToday": true,
  "classTodayDate": "2025-11-01",
  "activeSessionId": "-NXXXX"
}
```

#### /Enrollments/{courseId}/{studentId}

> Key is the student's school ID (e.g., "CSC/22/001"), NOT the Firebase UID

```json
{
  "studentName": "Alice Mutoni",
  "studentId": "CSC/22/001",
  "enrolledAt": 1717200000000,
  "totalClasses": 12, // sessions held so far
  "attendedClasses": 10, // sessions student was present
  "totalPlannedClasses": 30, // total scheduled sessions in course
  "attendancePercentage": 33, // attended / totalPlanned * 100
  "eligibleForExam": false, // pct >= 50
  "lastScan": "2025-11-01T08:15:00Z"
}
```

#### /ClassSessions/{courseId}/{sessionId}

```json
{
  "date": "2025-11-01",
  "markedByLecturer": true,
  "createdAt": 1730437200000
}
```

#### /Attendance/{courseId}/{sessionId}/{studentId}

```json
{
  "status": "present", // "present" | "absent"
  "scanTime": "2025-11-01T08:15:30Z",
  "studentId": "CSC/22/001"
}
```

#### /Departments/{deptId}

```json
{
  "name": "Computer Science",
  "code": "CS",
  "createdAt": 1717200000000
}
```

#### /Rooms/{roomId}

```json
{
  "name": "Lab 1 — Ground Floor",
  "building": "Science Block",
  "floor": "Ground",
  "capacity": 30,
  "department": "CS"
}
```

---

## PART 3 — USER ROLES AND FEATURES

### 3.1 Role Hierarchy

```
System Administrator  (highest privilege)
       ↓
Head of Department (HOD)  (department scope)
       ↓
Lecturer  (course scope)
       ↓
Student  (personal scope)
```

### 3.2 System Administrator

**Access**: Full system access across all departments.

**Capabilities**:

- Create, edit, deactivate, and permanently delete user accounts for HODs, Lecturers, and Students
- Delete Firebase Auth accounts (via server-side Admin SDK API route)
- Assign and re-assign RFID card UIDs to student accounts
- Manage departments (create, edit, delete)
- Manage physical rooms/classrooms (create, edit, delete)
- View system-wide analytics: total users, role distribution, department stats
- Reset passwords via email for any user
- Toggle active/inactive status for any account
- View charts: user role distribution, users per department, account activity
- **Notifications panel** listing everything that needs attention: students with no
  Student ID or no RFID card, one card assigned to two students, departments with
  no HOD, courses with no lecturer, deactivated accounts, and students who have
  fallen below the exam-eligibility threshold
- **Detail pages** for every user, department and room, reached by clicking a row

**Key Technical Notes**:

- Uses `secondaryAuth` (a second Firebase app instance) to create user accounts without logging the admin out
- Delete operations use `/api/delete-user` Next.js API route with Firebase Admin SDK for full Auth + DB cleanup, including every `/Enrollments` entry belonging to the deleted student
- Requires `.env.local` with `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`
- Referential-integrity guards: a department cannot be deleted while users, courses or rooms still reference it, and a room cannot be deleted while a course is scheduled in it
- Uniqueness guards: Student IDs and RFID card UIDs are checked for collisions before being saved
- A student's `studentId` is locked once they hold enrollments, because it is the database key under `/Enrollments`

### 3.3 Head of Department (HOD)

**Access**: Department-scoped — only sees data for their assigned department.

**Capabilities**:

- Create and fully edit courses within their department (name, code, lecturer, dates, times, class days, room, enrollment key)
- Assign and reassign lecturers to courses
- Extend course end dates
- Assign a room to a course, chosen from the rooms the administrator registered
- View all lecturers and students in their department
- View per-course attendance reports with charts (attendance per session, eligibility breakdown)
- View enrollment breakdowns (eligible vs. ineligible students)
- View student profiles and full session-by-session attendance history
- View lecturer profiles and their assigned courses
- Generate enrollment keys for new courses
- Export department, course and eligibility reports as CSV
- Receive notifications: courses with no lecturer, courses past their start or end date, students below the eligibility threshold, students with no RFID card

**Key Technical Notes**:

- Data is filtered by `currentUser.department` — HOD only sees courses, lecturers, and students belonging to their department; detail pages re-check department scope so a hand-typed URL cannot leak another department's data
- Course creation automatically generates a random alphanumeric enrollment key, validated for uniqueness across all courses
- Deleting a course also removes its enrollments, class sessions and attendance records, so no orphaned data remains

### 3.4 Lecturer

**Access**: Course-scoped — only sees courses assigned to them.

**Capabilities**:

- Start and end courses (transition: pending → active → ended)
- Mark a class session for today (creates a ClassSession record and initializes attendance for all enrolled students as "absent")
- Finalize attendance at end of class (updates percentages and eligibility)
- Connect to RFID reader via Web Serial API (Chrome only, requires USB)
- Run live RFID scanning sessions — students scan cards, system marks present in real-time
- Extend course end dates
- View real-time reports: average attendance, eligible/ineligible counts, per-student breakdown
- View charts: enrollment stats per course, eligibility distribution, present/absent per session
- See a live "not yet scanned" list during a session, so nobody is missed before it is closed
- Open any past session and **manually correct** a record when a card would not read — the
  correction is flagged as manual and the student's percentage and eligibility are
  recalculated immediately
- Drill into one student's full record for a course, session by session
- Export attendance, eligibility, single-session and filtered-history reports as CSV

**RFID Workflow**:

1. Lecturer clicks "Start Session" in the UI → creates ClassSession in Firebase, marks all enrolled students as "absent"
2. Lecturer connects RC522 RFID reader via USB → Web Serial API opens at 115200 baud
3. Lecturer clicks "Start Attendance Scanning" → UI enters scanning mode
4. Each student taps their RFID card → ESP8266 reads card, sends "UID:XXXXXXXXXX\n" over serial
5. Browser receives UID → looks up student with matching rfidUid in enrolled students → marks "present" in Firebase
6. Lecturer clicks "End Session" (or finalize) → updates attendancePercentage and eligibleForExam for all students

**Attendance Percentage Calculation**:

```
attendancePercentage = (attendedClasses / totalPlannedClasses) * 100
```

Where `totalPlannedClasses` is calculated by counting every class day (from course days array) between startDate and endDate. Using the full course duration as the denominator ensures that missing one class early in the semester does not cause a dramatic drop in percentage.

**Eligibility**:

```
eligibleForExam = attendancePercentage >= 50
```

A student must have attended at least 50% of all planned class sessions to be eligible for final examinations.

### 3.5 Student

**Access**: Personal scope — own courses and attendance only.

**Capabilities**:

- Enroll in courses using an enrollment key provided by their lecturer/HOD
- View all enrolled courses with attendance percentage and eligibility status
- See animated attendance progress rings per course
- Open a course to see their own **session-by-session attendance history**, with the
  exact scan time for every class they attended
- See exactly how many more sessions they must attend to become eligible, and a
  warning when too few sessions remain for that to still be possible
- Download their own attendance record for a course as CSV
- View personal profile with Student ID and RFID Card UID
- Request password reset via email
- View eligibility status for each course with clear visual indicators
- View charts: attendance per course, eligibility breakdown

**Enrollment Flow**:

1. Student enters enrollment key → system finds matching course → verifies course is active → creates enrollment record under `/Enrollments/{courseId}/{studentId}` where studentId is their school ID (e.g., "CSC/22/001")
2. Initial values: `attendancePercentage: 100, eligibleForExam: true, totalClasses: 0`

**Important Constraint**: Students must have both `studentId` (school ID) AND `rfidUid` (RFID card UID) set by admin before they can be recognized during scanning. The `studentId` is the enrollment key used in database paths; the `rfidUid` links the physical card to their record.

---

## PART 4 — HARDWARE SYSTEM

### 4.1 Hardware Components

| Component       | Model              | Purpose                                         |
| --------------- | ------------------ | ----------------------------------------------- |
| Microcontroller | ESP8266 NodeMCU v3 | Wi-Fi MCU, reads RFID and sends UID over serial |
| RFID Reader     | RC522 (MFRC522)    | 13.56 MHz RFID/NFC reader module                |
| RFID Cards      | Mifare Classic 1K  | Student identification cards (13.56 MHz)        |
| Buzzer          | Passive 5V Buzzer  | Audio feedback on successful scan               |
| USB Cable       | Micro-USB          | Power + serial data to laptop                   |

### 4.2 ESP8266 ↔ RC522 Wiring

| RC522 Pin | ESP8266 NodeMCU Pin | GPIO    |
| --------- | ------------------- | ------- |
| SDA (SS)  | D2                  | GPIO 4  |
| SCK       | D5                  | GPIO 14 |
| MOSI      | D7                  | GPIO 13 |
| MISO      | D6                  | GPIO 12 |
| RST       | D1                  | GPIO 5  |
| 3.3V      | 3V3                 | —       |
| GND       | GND                 | —       |

**Buzzer**: Connected between D3 (GPIO 0) and GND.

### 4.3 Arduino Firmware Logic

```cpp
// Pseudo-code of Arduino firmware
void setup() {
  Serial.begin(115200);      // MUST match browser baud rate
  SPI.begin();
  mfrc522.PCD_Init();
  Serial.println("RFID_READY");  // Signals to browser that device is ready
  pinMode(BUZZER_PIN, OUTPUT);
}

void loop() {
  if (mfrc522.PICC_IsNewCardPresent() && mfrc522.PICC_ReadCardSerial()) {
    // Read UID bytes
    String uid = "";
    for (byte i = 0; i < mfrc522.uid.size; i++) {
      uid += String(mfrc522.uid.uidByte[i], HEX);
    }
    uid.toUpperCase();

    // Send UID to laptop over serial
    Serial.println("UID:" + uid);

    // Beep buzzer for confirmation
    digitalWrite(BUZZER_PIN, HIGH);
    delay(100);
    digitalWrite(BUZZER_PIN, LOW);

    mfrc522.PICC_HaltA();
    delay(500);  // debounce
  }
}
```

### 4.4 Web Serial API (Browser Side)

The system uses the Web Serial API (Chrome 89+, Edge 89+) to receive serial data from the ESP8266. This is implemented in the lecturer dashboard:

```javascript
const port = await navigator.serial.requestPort();
await port.open({ baudRate: 115200 });

// Stream reader with line buffering
const decoder = new TextDecoderStream();
port.readable.pipeTo(decoder.writable);
const reader = decoder.readable.getReader();

// Parse lines starting with "UID:"
while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += value;
  const lines = buffer.split("\n");
  buffer = lines.pop();
  for (const line of lines) {
    if (line.trim().startsWith("UID:")) {
      const uid = line.replace("UID:", "").trim().toUpperCase();
      handleCardScan(uid);
    }
  }
}
```

**Important**: The Arduino IDE Serial Monitor must be closed before connecting via the browser, as it holds an exclusive lock on the serial port.

---

## PART 5 — APPLICATION FEATURES DETAIL

### 5.1 Real-Time Data Synchronization

All dashboards use Firebase's `onValue()` listener for real-time updates. When a student scans their card and is marked present, all open lecturer dashboards and HOD dashboards instantly reflect the change without requiring a page refresh.

```javascript
// Example: real-time attendance listener
onValue(ref(db, `/Attendance/${courseId}/${sessionId}`), (snap) => {
  setAttendance(snap.val() || {});
});
```

### 5.2 Multi-User Authentication Flow

1. User navigates to login page (`/`)
2. Enters email and password → Firebase Auth validates credentials
3. On success, fetches user record from `/Users/{uid}`
4. Checks `role` field → redirects to appropriate dashboard:
   - `systemAdmin` → `/dashboard/admin`
   - `hod` → `/dashboard/hod`
   - `lecturer` → `/dashboard/lecturer`
   - `student` → `/dashboard/student`
5. Each dashboard has an auth guard in `useEffect` that re-validates the role on mount

### 5.3 Charts and Analytics

All dashboards include real-time Recharts-powered charts:

**Admin Dashboard**:

- Donut chart: User role distribution (Students, Lecturers, HODs)
- Bar chart: Users per department (Students + Lecturers per dept)

**HOD Dashboard**:

- Bar chart: Average attendance % per course
- Pie chart: Eligible vs. ineligible students across all department courses

**Lecturer Dashboard**:

- Bar chart: Enrolled, eligible, and ineligible students per course
- Donut chart: Overall student eligibility across all courses

**Student Dashboard**:

- Bar chart: Attendance % per enrolled course (colored green/red based on threshold)
- Pie chart: Eligible vs. ineligible courses breakdown

### 5.4 Attendance Eligibility Algorithm

```
GIVEN:
  - course.startDate     (e.g., "2025-09-01")
  - course.endDate       (e.g., "2025-12-15")
  - course.days          (e.g., ["Monday", "Wednesday"])
  - enrollment.attendedClasses (running count of attended sessions)

STEP 1: Calculate totalPlannedSessions
  totalPlanned = 0
  for each day between startDate and endDate:
    if day falls on a class day (in course.days):
      totalPlanned++

STEP 2: Calculate attendance percentage
  pct = (attendedClasses / totalPlanned) * 100

STEP 3: Determine eligibility
  eligibleForExam = (pct >= 50)

RESULT: If a course has 30 planned sessions and student attended 15:
  pct = (15/30)*100 = 50% → ELIGIBLE

  If student attends first 5 of 5 sessions held (course has 30 total):
  pct = (5/30)*100 = 16.7% → NOT YET ELIGIBLE (needs 15+ sessions)
```

This algorithm ensures realistic percentage movements — missing one class in a 30-session course only drops the percentage by ~3.3%, not by 25-30% as with a naive sessions-held denominator.

### 5.5 Security Features

- **Role-based route protection**: every dashboard and detail page runs through the shared `useRoleGuard` hook, which verifies the signed-in user, loads their profile, and redirects anyone with the wrong role to their own dashboard
- **Deactivated accounts are blocked**: `active: false` is enforced both at login and by the route guard, which signs the user out and explains why on the login page
- **Department and ownership scoping**: HOD detail pages re-check `department`, and lecturer detail pages re-check `assignedLecturer`, so editing a URL by hand cannot expose another department's or lecturer's data
- **Server-side deletion with authorisation**: `/api/delete-user` verifies the caller's ID token **and then reads their role from the database** — a valid token alone is not enough, since every signed-in student has one. Only `systemAdmin` may proceed, and an administrator cannot delete their own account
- **Secondary Auth**: Admin uses a second Firebase app instance (`secondaryAuth`) to create users without disrupting the admin's own session
- **No plaintext credentials**: Firebase Admin private key loaded from `.env.local`, never exposed to client
- **Input sanitization**: RFID UIDs uppercased and trimmed; student IDs uppercased; enrollment keys validated against database

### 5.7 Error Handling

Every failure path is turned into a sentence the user can act on — no raw Firebase
codes, no stack traces, and no silent failures:

| Layer                     | Behaviour                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `lib/errors.js`           | Maps Firebase Auth codes (`auth/wrong-password`, `auth/too-many-requests`, …) and database errors (`PERMISSION_DENIED`) to plain English |
| Forms and modals          | Validation failures appear inline, above the fields, before anything is written                                                     |
| Actions                   | Success and failure both raise a toast; destructive actions are confirmed first through a typed confirmation dialog                  |
| Realtime listeners        | `useRealtime` surfaces listener errors as a dismissible banner with a retry, instead of leaving an empty table with no explanation   |
| API routes                | Structured JSON errors with correct status codes (401 unauthenticated, 403 wrong role, 400 bad request, 503 missing configuration)   |
| Uncaught runtime errors   | `app/error.jsx` catches them per route; `app/global-error.jsx` is the last-resort boundary                                           |
| Missing records           | Detail pages show a clear "not found" state with a route back, rather than crashing on undefined data                                |

### 5.6 CSS Design System

The application uses CSS custom properties (variables) for consistent theming:

The palette is a light working surface with bold ULK-flavoured accents, and a
dark sidebar retained for contrast:

```css
:root {
  /* Brand accents */
  --yellow: #fcf300; /* Warning / pending / admin accent */
  --green: #38b000; /* Success / present / HOD accent */
  --cyan: #48cae4; /* Primary action / lecturer & student accent */
  --danger: #e63946; /* Error / absent / ineligible */

  /* Neutrals — light theme */
  --bg: #f8f9fa; /* Page background */
  --surface: #ffffff; /* Card/panel background */
  --surface-alt: #f1f3f5; /* Elevated / inset surface */
  --border: #e2e8f0; /* Border color */

  /* Text */
  --text: #0f172a; /* Primary text */
  --text-muted: #475569; /* Secondary text */
  --text-faint: #94a3b8; /* Tertiary text */

  /* Sidebar (kept dark for contrast against the light content area) */
  --sidebar-bg: #0f172a;
  --sidebar-text: #94a3b8;
  --sidebar-active: #fcf300;

  /* Typography */
  --font-display: "Bricolage Grotesque", sans-serif;
  --font-body: "DM Sans", sans-serif;
}
```

Each accent also has `-dark`, `-light` and `-bg` variants (e.g. `--green-dark`,
`--green-light`, `--green-bg`) so badges, alerts and field tiles can be built
from tokens rather than hard-coded colours. Every role is given one accent —
yellow for the administrator, green for the HOD, cyan for lecturers and
students — which is applied consistently to the sidebar brand mark, avatars and
the account menu.

---

## PART 6 — PROJECT FILE STRUCTURE

```
smart_attendance_system_dashboard/
├── app/
│   ├── globals.css                          # Design system: CSS variables, components, responsive rules
│   ├── layout.jsx                           # Root layout: fonts, metadata
│   ├── page.jsx                             # Login page (/) — fixed to the viewport, never scrolls
│   ├── not-found.jsx                        # Custom 404 page
│   ├── error.jsx                            # Route-level error boundary (uncaught runtime errors)
│   ├── global-error.jsx                     # Root error boundary (renders its own <html>/<body>)
│   ├── api/
│   │   └── delete-user/route.js             # POST /api/delete-user — Admin SDK account + data deletion
│   └── dashboard/
│       ├── admin/
│       │   ├── page.jsx                     # Admin dashboard (panels via ?panel=)
│       │   ├── users/[uid]/page.jsx         # User detail: profile, enrollments, session history
│       │   ├── departments/[code]/page.jsx  # Department detail: staff, courses, rooms
│       │   └── rooms/[roomId]/page.jsx      # Room detail: scheduled courses, capacity warnings
│       ├── hod/
│       │   ├── page.jsx                     # HOD dashboard
│       │   ├── courses/[courseId]/page.jsx  # Course detail: charts, roster, session history
│       │   ├── students/[uid]/page.jsx      # Student profile + per-course attendance history
│       │   └── lecturers/[uid]/page.jsx     # Lecturer profile + assigned courses
│       ├── lecturer/
│       │   ├── page.jsx                     # Lecturer dashboard (incl. RFID scanning panel)
│       │   └── courses/[courseId]/
│       │       ├── page.jsx                 # Course detail + session control
│       │       ├── sessions/[sessionId]/page.jsx   # Session register + manual correction
│       │       └── students/[uid]/page.jsx  # One student's record for that course
│       └── student/
│           ├── page.jsx                     # Student dashboard
│           └── courses/[courseId]/page.jsx  # Own attendance record, session by session
├── components/
│   ├── DashboardShell.jsx                   # Sidebar + topbar + account menu (shared chrome)
│   ├── ui.jsx                               # Badges, stat cards, fields, modals, toasts, empty states
│   ├── EditUserModal.jsx                    # Edit an HOD / lecturer / student account
│   └── CourseFormModal.jsx                  # Create or edit a course (shared validation)
├── hooks/
│   ├── useRoleGuard.js                      # Auth + role + active-account guard for every dashboard
│   └── useRealtime.js                       # Multi-path onValue subscription with error surfacing
├── lib/
│   ├── firebase.js                          # Firebase client SDK init + secondaryAuth
│   ├── firebaseAdmin.js                     # Firebase Admin SDK (lazy init, Auth + Database)
│   ├── attendance.js                        # calcTotalPlanned, eligibility, session/course statistics
│   ├── session.js                           # Start / finalise / correct a class session
│   ├── errors.js                            # Firebase error code → human-readable message
│   ├── csv.js                               # CSV report generation and download
│   └── nav.js                               # Sidebar navigation config per role
├── public/
│   └── LOGO-ULK.png                         # ULK University logo
├── .env.local                               # Firebase Admin credentials (NOT committed to git)
├── next.config.mjs                          # Next.js configuration
├── package.json                             # Dependencies
└── AGENTS.md / CLAUDE.md                    # AI agent instructions for this codebase
```

### 6.1 Navigation Model

The four dashboard index pages render their panels from a `?panel=` query
parameter (`/dashboard/admin?panel=students`). Detail pages are real routes, so
every record — a user, a department, a room, a course, a session, one student's
record inside one course — has its own shareable, bookmarkable URL, and the
browser Back button behaves as users expect. `DashboardShell` renders the same
sidebar and topbar on both, so moving from a table into a detail page never
feels like leaving the application.

---

## PART 7 — SETUP AND DEPLOYMENT

### 7.1 Local Development Setup

```bash
# 1. Clone or download the project
cd smart_attendance_system_dashboard

# 2. Install dependencies
npm install

# 3. Configure Firebase
# Create .env.local with:
FIREBASE_PROJECT_ID=your_project_id
FIREBASE_CLIENT_EMAIL=your_service_account_email
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# 4. Run development server
npm run dev
# Open http://localhost:3000
```

### 7.2 Firebase Project Setup

1. Go to https://console.firebase.google.com
2. Create project or use existing: `smartattendancesystemesp8266`
3. Enable **Authentication** → **Email/Password** sign-in
4. Enable **Realtime Database** → Start in test mode (then add security rules)
5. Generate **Service Account** key: Project Settings → Service Accounts → Generate new private key
6. Copy `projectId`, `client_email`, and `private_key` to `.env.local`

### 7.3 Firebase Realtime Database Security Rules

```json
{
  "rules": {
    ".read": "auth != null",
    ".write": "auth != null",
    "Users": {
      "$uid": {
        ".read": "auth != null",
        ".write": "auth.uid === $uid || root.child('Users').child(auth.uid).child('role').val() === 'systemAdmin' || root.child('Users').child(auth.uid).child('role').val() === 'hod'"
      }
    }
  }
}
```

### 7.4 Arduino Firmware Setup

1. Install **Arduino IDE** 2.x
2. Add ESP8266 board: File → Preferences → Additional Board Manager URLs:
   `https://arduino.esp8266.com/stable/package_esp8266com_index.json`
3. Install **MFRC522** library by GithubCommunity
4. Select board: **NodeMCU 1.0 (ESP-12E Module)**
5. Upload the firmware
6. **Close Arduino Serial Monitor** before using the web app

---

## PART 8 — CHAPTER STRUCTURE GUIDE FOR ACADEMIC REPORT

### Chapter 1: Introduction

- **1.1 Background**: Traditional attendance problems in Rwandan universities; ULK context
- **1.2 Problem Statement**: Proxy attendance, manual errors, no real-time data
- **1.3 Objectives**: Primary objective (automate RFID attendance), specific objectives (implement roles, provide real-time charts, ensure eligibility tracking)
- **1.4 Scope**: ULK university context; web + hardware; 4 user roles; Firebase cloud
- **1.5 Significance**: Time savings, accuracy, exam eligibility compliance
- **1.6 Report Structure**: Overview of chapters

### Chapter 2: Literature Review

- **2.1 Attendance Management Systems Review**: Previous systems (biometric, QR code, manual), their limitations
- **2.2 RFID Technology**: How RFID works, 13.56 MHz HF RFID (ISO 14443), Mifare Classic
- **2.3 Web Technologies**: React/Next.js ecosystem review; Firebase real-time capabilities vs. alternatives (MongoDB, REST APIs)
- **2.4 Existing Systems**: Review of commercial attendance systems (e.g., Classo, Classter, SIMS); gaps they leave
- **2.5 Theoretical Framework**: Role-Based Access Control (RBAC), real-time database model, client-server architecture
- **2.6 Research Gap**: No open-source, self-hostable RFID attendance system built specifically for African HEIs with Rwandan context

### Chapter 3: System Design and Methodology

- **3.1 System Requirements**:
  - Functional: RFID scanning, role-based dashboards, eligibility calculation, real-time charts
  - Non-functional: Performance (<500ms response), security (auth guards, server-side deletion), usability (no training needed)
- **3.2 System Architecture**: 3-tier (client, Firebase, hardware); diagram
- **3.3 Database Design**: Entity-relationship concepts mapped to Firebase NoSQL schema; path design decisions
- **3.4 UI/UX Design**: Design system (colors, typography, components); wireframes/screenshots
- **3.5 Methodology**: Agile iterative development; incremental feature rollout
- **3.6 Hardware Design**: ESP8266 + RC522 wiring diagram; firmware flowchart
- **3.7 Attendance Algorithm**: calcTotalPlanned logic; eligibility threshold justification

### Chapter 4: Implementation and Testing

- **4.1 Development Environment**: Tools used (VS Code, Node.js, npm, Arduino IDE)
- **4.2 Frontend Implementation**: Next.js App Router structure; component design; real-time Firebase listeners; Recharts integration
- **4.3 Authentication Implementation**: Multi-role auth guard; secondary app for user creation; Admin SDK for deletion
- **4.4 RFID Integration**: Web Serial API implementation; buffer handling; UID matching algorithm (stale closure fix with useRef)
- **4.5 Hardware Implementation**: Arduino firmware; SPI configuration; buzzer feedback
- **4.6 API Routes**: `/api/delete-user` with Firebase Admin SDK; ID token verification
- **4.7 Testing**:
  - Unit testing: Attendance calculation function with edge cases
  - Integration testing: RFID scan → Firebase write → dashboard update
  - User acceptance testing: Each role's workflow tested with real users
  - Security testing: Route protection, token validation
- **4.8 Challenges and Solutions**:
  - Stale closure in RFID scan handler → solved with `useRef` pattern
  - Firebase Admin SDK crash at build time → lazy initialization
  - Serial port exclusive lock → documented Arduino IDE conflict
  - React 19 ref-during-render error → moved to `useEffect`

### Chapter 5: Conclusions and Recommendations

**5.1 Summary**
ULK SSAS successfully delivers an automated, RFID-based attendance system for Université Libre de Kigali. The system eliminates proxy attendance, reduces lecturer administrative burden, and provides real-time analytics to all stakeholders. The four-role architecture (Admin, HOD, Lecturer, Student) ensures appropriate data access control while maintaining system usability.

**5.2 Achievements vs. Objectives**
| Objective | Status |
|-----------|--------|
| RFID-based attendance scanning | ✅ Achieved |
| Real-time cloud synchronization | ✅ Achieved |
| Role-based access control (4 roles) | ✅ Achieved |
| Automatic eligibility calculation | ✅ Achieved |
| Real-time charts and analytics | ✅ Achieved |
| Secure multi-user authentication | ✅ Achieved |
| Hardware (ESP8266 + RC522) integration | ✅ Achieved |
| Per-record detail pages for every entity | ✅ Achieved |
| Notification / early-warning system for all stakeholders | ✅ Achieved |
| Manual attendance correction when a card fails to read | ✅ Achieved |
| CSV export of attendance, eligibility and history reports | ✅ Achieved |
| Comprehensive, user-facing error handling | ✅ Achieved |

**5.3 Limitations**

- Web Serial API requires Chrome/Edge browser; Safari/Firefox not supported
- Offline operation not supported; requires stable internet for Firebase sync
- Single RC522 reader per classroom — scaling to large lecture halls would require multiple readers or a network-connected reader
- RFID cards can theoretically be cloned; a more secure system would use RFID + PIN

**5.4 Recommendations for Future Work**

1. **Mobile App**: Develop a React Native / Flutter companion app for Android/iOS
2. **NFC-enabled Phones**: Allow students to use their NFC-enabled phones instead of physical cards
3. **Offline Mode**: Implement Progressive Web App (PWA) with IndexedDB offline caching + sync
4. **SMS Notifications**: Integrate Africa's Talking or Twilio to send SMS alerts when student falls below 75% threshold
5. **Facial Recognition**: Add OpenCV-based face detection as secondary verification layer
6. **PDF Reports**: CSV export is implemented for attendance, eligibility, single sessions and filtered history; generating signed PDF registers for end-of-semester submission remains future work
7. **Multi-Campus**: Extend to support multiple ULK campuses with campus-level admin role
8. **Room-Based Readers**: Assign RFID readers to specific rooms; auto-detect which course is in session

**5.5 References**
_(The following are suggested reference categories; expand with actual sources in APA 7th edition)_

1. Firebase Official Documentation — Google LLC (2024). Firebase Realtime Database. https://firebase.google.com/docs/database
2. Next.js Documentation — Vercel Inc. (2024). Next.js 14 App Router. https://nextjs.org/docs
3. ESP8266 Community. (2024). ESP8266 Arduino Core. https://arduino-esp8266.readthedocs.io/
4. MFRC522 Library. Miguelbalboa (2024). Arduino RFID Library for MFRC522. GitHub.
5. W3C (2024). Web Serial API Specification. https://wicg.github.io/serial/
6. Recharts Documentation. (2024). Recharts — A composable charting library. https://recharts.org/
7. OWASP Foundation. (2024). OWASP Top 10. https://owasp.org/Top10/
8. Firebase Auth Documentation — Google LLC (2024). Firebase Authentication. https://firebase.google.com/docs/auth
9. React Documentation — Meta Platforms (2024). React 19. https://react.dev/
10. ISO/IEC 14443 — Identification cards — Contactless integrated circuit cards.

**5.6 Appendices**

_Appendix A: Database Security Rules_
(Full Firebase Realtime Database security rules — see Section 7.3)

_Appendix B: ESP8266 Firmware Source Code_
(Complete Arduino C++ source code with comments)

_Appendix C: API Route Implementation_
(Next.js `/api/delete-user/route.js` source code)

_Appendix D: Environment Configuration Template_

```
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
```

_Appendix E: System Screenshots_
(Login page, Admin dashboard, HOD dashboard, Lecturer dashboard with RFID scanning, Student dashboard, 404 page)

_Appendix F: Hardware Bill of Materials_
| Item | Quantity | Unit Cost (RWF) | Total |
|------|----------|----------------|-------|
| ESP8266 NodeMCU v3 | 1 | ~3,500 | 3,500 |
| RC522 RFID Module | 1 | ~2,000 | 2,000 |
| Mifare Classic 1K Cards | 30 | ~400 | 12,000 |
| Passive Buzzer | 1 | ~200 | 200 |
| Jumper Wires | 10 | ~50 | 500 |
| Micro-USB Cable | 1 | ~500 | 500 |
| **Total** | — | — | **~18,700 RWF** |

---

## PART 9 — KEY TECHNICAL DECISIONS & JUSTIFICATIONS

### Why Firebase over a Traditional Database?

Firebase Realtime Database was chosen for its built-in real-time push notifications (`onValue()`), which are essential for live attendance scanning. A traditional REST API + PostgreSQL setup would require polling or WebSocket implementation. Firebase eliminates this complexity while providing built-in authentication, security rules, and a generous free tier.

### Why Next.js App Router?

Next.js provides both client-side rendering (for interactive dashboards) and server-side capabilities (for the `/api/delete-user` route) in one framework. The App Router's file-based routing makes dashboard structure intuitive, and the `"use client"` directive allows precise control over which components use React hooks.

### Why Web Serial API instead of Wi-Fi?

The ESP8266 supports Wi-Fi, but using it as a Wi-Fi device would require network configuration that varies per classroom and institution. The Web Serial API approach is simpler to deploy — the lecturer simply plugs in the USB cable and connects via Chrome. No network setup, no IP configuration, no firewall issues.

### Why Separate studentId from rfidUid?

`studentId` is the academic identifier (e.g., "CSC/22/001") used as the enrollment key in database paths and on reports. `rfidUid` is the hardware identifier of the physical RFID card (hex UID, e.g., "A1B2C3D4"). Keeping them separate allows:

1. A student to replace a lost card without changing their academic record paths
2. The admin to assign/update RFID cards independently from enrollment
3. Clear separation of academic identity vs. hardware identity

### Why calcTotalPlanned() uses course start/end/days?

Using sessions-held as the denominator causes dramatic percentage swings early in a course (e.g., missing the 3rd class of 3 held drops from 100% to 67%). Using the full course duration (all scheduled sessions from start to end date) as the denominator means each class represents a small fraction of the total, resulting in gradual, realistic percentage changes throughout the semester.

---

_Document generated for ULK SSAS project — June 2026_
_Project by: [Student Name] — [Student ID]_
_Supervisor: [Supervisor Name]_
_Université Libre de Kigali (ULK)_
