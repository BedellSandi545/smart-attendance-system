"use client";

import { useEffect, useMemo, useState } from "react";
import { onValue, ref } from "firebase/database";
import { db } from "@/lib/firebase";
import { friendlyError } from "@/lib/errors";

/**
 * Subscribes to several Realtime Database paths at once.
 *
 * `paths` is a plain object like `{ users: "/Users", courses: "/Courses" }`.
 * Unlike a bare `onValue()` call this surfaces listener failures (most often
 * PERMISSION_DENIED or a dropped connection) instead of leaving the UI stuck on
 * an empty state with no explanation.
 *
 * Returns `{ data, loading, error, clearError }`.
 */
export function useRealtime(paths, enabled = true) {
  const key = useMemo(() => JSON.stringify(paths), [paths]);
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return undefined;

    const spec = JSON.parse(key);
    const names = Object.keys(spec);
    const settled = new Set();

    const markSettled = (name) => {
      settled.add(name);
      if (settled.size >= names.length) setLoading(false);
    };

    const unsubs = names.map((name) =>
      onValue(
        ref(db, spec[name]),
        (snap) => {
          setData((prev) => ({ ...prev, [name]: snap.val() || {} }));
          markSettled(name);
        },
        (err) => {
          setError(
            friendlyError(err, "Could not load live data from the database."),
          );
          markSettled(name);
        },
      ),
    );

    return () => unsubs.forEach((u) => u());
  }, [key, enabled]);

  return { data, loading, error, clearError: () => setError("") };
}
