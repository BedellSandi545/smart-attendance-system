import { initializeApp, getApps } from "firebase-admin/app";
import { credential } from "firebase-admin";
import { getAuth } from "firebase-admin/auth";

function getAdminApp() {
  const existing = getApps().find((a) => a.name === "admin");
  if (existing) return existing;

  return initializeApp(
    {
      credential: credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      }),
    },
    "admin",
  );
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}
