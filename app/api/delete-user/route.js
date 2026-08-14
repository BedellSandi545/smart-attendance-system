import { NextResponse } from "next/server";
import { AdminConfigError, getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (message, status) =>
  NextResponse.json({ error: message }, { status });

/**
 * POST /api/delete-user  { uid }
 *
 * Permanently removes an account. Runs entirely server-side with the Admin SDK:
 *
 *   1. the caller's ID token is verified,
 *   2. the caller's role is read from the database and must be `systemAdmin`
 *      (a valid token on its own is NOT enough — any signed-in student has one),
 *   3. the Firebase Auth account is deleted,
 *   4. the /Users record and every /Enrollments entry belonging to that person
 *      are removed, so no orphaned attendance rows are left behind.
 */
export async function POST(request) {
  let adminAuth;
  let adminDb;

  try {
    adminAuth = getAdminAuth();
    adminDb = getAdminDb();
  } catch (err) {
    if (err instanceof AdminConfigError) return fail(err.message, err.status);
    return fail(
      "Server could not reach the authentication service. Please try again later.",
      503,
    );
  }

  // ── 1. Authenticate the caller ──────────────────────────────
  const authHeader = request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return fail("You must be signed in to perform this action.", 401);
  }

  let caller;
  try {
    caller = await adminAuth.verifyIdToken(authHeader.slice(7));
  } catch {
    return fail("Your session has expired. Please sign in again.", 401);
  }

  // ── 2. Authorise: system administrators only ────────────────
  let callerRole;
  try {
    const snap = await adminDb.ref(`/Users/${caller.uid}/role`).get();
    callerRole = snap.val();
  } catch {
    return fail("Could not verify your permissions. Please try again.", 502);
  }

  if (callerRole !== "systemAdmin") {
    return fail("Only a system administrator can delete accounts.", 403);
  }

  // ── 3. Validate the target ──────────────────────────────────
  let body;
  try {
    body = await request.json();
  } catch {
    return fail("Malformed request.", 400);
  }

  const uid = typeof body?.uid === "string" ? body.uid.trim() : "";
  if (!uid) return fail("No account was specified for deletion.", 400);
  if (uid === caller.uid) {
    return fail("You cannot delete the account you are signed in with.", 400);
  }

  // ── 4. Delete the Auth account ──────────────────────────────
  try {
    await adminAuth.deleteUser(uid);
  } catch (err) {
    // A database record without a matching Auth account is still worth cleaning
    // up, so only a genuine failure aborts here.
    if (err?.code !== "auth/user-not-found") {
      return fail(
        err?.message || "Could not delete the sign-in account.",
        502,
      );
    }
  }

  // ── 5. Clean up the database ────────────────────────────────
  try {
    const userSnap = await adminDb.ref(`/Users/${uid}`).get();
    const profile = userSnap.val();

    const updates = { [`/Users/${uid}`]: null };

    // Enrollments are keyed by the school student ID, not the Firebase UID.
    const studentId = profile?.studentId;
    if (studentId) {
      const enrollSnap = await adminDb.ref("/Enrollments").get();
      const enrollments = enrollSnap.val() || {};
      Object.entries(enrollments).forEach(([courseId, students]) => {
        if (students && students[studentId] !== undefined) {
          updates[`/Enrollments/${courseId}/${studentId}`] = null;
        }
      });
    }

    await adminDb.ref().update(updates);

    return NextResponse.json({
      success: true,
      deletedEnrollments: Object.keys(updates).length - 1,
    });
  } catch (err) {
    return fail(
      `The sign-in account was removed, but its records could not be cleaned up: ${
        err?.message || "database error"
      }`,
      502,
    );
  }
}
