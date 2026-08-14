"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { get, ref } from "firebase/database";
import { auth, db } from "@/lib/firebase";
import { friendlyError } from "@/lib/errors";

const HOME_BY_ROLE = {
  systemAdmin: "/dashboard/admin",
  hod: "/dashboard/hod",
  lecturer: "/dashboard/lecturer",
  student: "/dashboard/student",
};

/**
 * Guards a dashboard route.
 *
 * - not signed in            → back to the login page
 * - signed in, wrong role    → redirected to their own dashboard
 * - account deactivated      → signed out, login page explains why
 * - profile read failed      → `status: "error"` so the page can show a retry
 *   screen instead of silently bouncing the user to the login page
 *
 * Returns `{ user, status, error, retry }` where `user` includes the uid.
 */
export function useRoleGuard(requiredRole) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setStatus("loading");
    setError("");
    setAttempt((a) => a + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const unsub = onAuthStateChanged(auth, async (account) => {
      if (cancelled) return;

      if (!account) {
        router.replace("/");
        return;
      }

      try {
        const snap = await get(ref(db, `/Users/${account.uid}`));
        if (cancelled) return;

        if (!snap.exists()) {
          await signOut(auth);
          router.replace("/?reason=no-profile");
          return;
        }

        const profile = snap.val();

        if (profile.active === false) {
          await signOut(auth);
          router.replace("/?reason=deactivated");
          return;
        }

        if (profile.role !== requiredRole) {
          router.replace(HOME_BY_ROLE[profile.role] || "/");
          return;
        }

        setUser({ uid: account.uid, ...profile });
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setError(
          friendlyError(err, "Could not load your account. Please try again."),
        );
        setStatus("error");
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [router, requiredRole, attempt]);

  return { user, status, error, retry };
}

/** Sign out and return to the login page. */
export async function signOutAndGoHome(router) {
  try {
    await signOut(auth);
  } finally {
    router.replace("/");
  }
}
