import { initializeApp, getApps } from "firebase-admin/app";
import { credential } from "firebase-admin";
import { getAuth } from "firebase-admin/auth";
import { getDatabase } from "firebase-admin/database";

const DATABASE_URL =
  process.env.FIREBASE_DATABASE_URL ||
  "https://smartattendancesystemesp8266-default-rtdb.firebaseio.com";

/** Thrown when .env.local is missing service-account credentials. */
export class AdminConfigError extends Error {
  constructor(missing) {
    super(
      `Server is not configured for privileged operations. Missing environment ${
        missing.length === 1 ? "variable" : "variables"
      }: ${missing.join(", ")}.`,
    );
    this.name = "AdminConfigError";
    this.status = 503;
  }
}

/**
 * Lazily initialised so a missing service account never crashes the build —
 * the failure surfaces at request time as a readable 503 instead.
 */
function getAdminApp() {
  const existing = getApps().find((a) => a.name === "admin");
  if (existing) return existing;

  const missing = [
    ["FIREBASE_PROJECT_ID", process.env.FIREBASE_PROJECT_ID],
    ["FIREBASE_CLIENT_EMAIL", process.env.FIREBASE_CLIENT_EMAIL],
    ["FIREBASE_PRIVATE_KEY", process.env.FIREBASE_PRIVATE_KEY],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length) throw new AdminConfigError(missing);

  return initializeApp(
    {
      credential: credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      }),
      databaseURL: DATABASE_URL,
    },
    "admin",
  );
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}

export function getAdminDb() {
  return getDatabase(getAdminApp());
}
