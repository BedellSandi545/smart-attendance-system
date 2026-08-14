/**
 * Central error translation.
 *
 * Firebase throws codes like "auth/wrong-password" or "PERMISSION_DENIED".
 * Nothing in the UI should ever surface a raw code or a stack trace, so every
 * catch block funnels through `friendlyError()` before the message reaches a
 * toast, an alert box or an error screen.
 */

const AUTH_MESSAGES = {
  "auth/user-not-found": "No account found with this email address.",
  "auth/wrong-password": "Incorrect password. Please try again.",
  "auth/invalid-credential": "Invalid email or password.",
  "auth/invalid-email": "That email address is not valid.",
  "auth/missing-email": "Please enter an email address.",
  "auth/user-disabled":
    "This account has been disabled. Contact your system administrator.",
  "auth/too-many-requests":
    "Too many attempts. Please wait a few minutes and try again.",
  "auth/email-already-in-use": "This email is already registered.",
  "auth/weak-password": "Password is too weak — use at least 6 characters.",
  "auth/network-request-failed":
    "Network error. Check your internet connection and try again.",
  "auth/requires-recent-login":
    "For security, please sign out and sign in again before retrying.",
  "auth/operation-not-allowed":
    "Email/password sign-in is not enabled for this project.",
  "auth/internal-error": "Authentication service error. Please try again.",
};

const DATABASE_MESSAGES = {
  PERMISSION_DENIED:
    "You do not have permission to perform this action. Contact your administrator.",
  UNAVAILABLE:
    "Cannot reach the database right now. Check your connection and try again.",
  NETWORK_ERROR: "Network error. Check your internet connection and try again.",
  DISCONNECTED: "Connection to the database was lost. Retrying...",
  "database/permission-denied":
    "You do not have permission to perform this action.",
};

/** Errors we raise ourselves; their message is already user-facing. */
export class AppError extends Error {
  constructor(message) {
    super(message);
    this.name = "AppError";
    this.isUserFacing = true;
  }
}

/**
 * Turn any thrown value into a sentence a student, lecturer, HOD or admin can
 * actually act on.
 */
export function friendlyError(err, fallback = "Something went wrong. Please try again.") {
  if (!err) return fallback;

  if (typeof err === "string") return err;

  if (err.isUserFacing && err.message) return err.message;

  const code = err.code || "";

  if (AUTH_MESSAGES[code]) return AUTH_MESSAGES[code];
  if (DATABASE_MESSAGES[code]) return DATABASE_MESSAGES[code];

  const raw = String(err.message || "");

  // Realtime Database surfaces these as plain messages, not codes.
  for (const [key, message] of Object.entries(DATABASE_MESSAGES)) {
    if (raw.toUpperCase().includes(key)) return message;
  }

  if (raw.includes("Failed to fetch") || raw.includes("NetworkError")) {
    return "Network error. Check your internet connection and try again.";
  }

  // Firebase wraps messages as "Firebase: <text> (auth/code)." — strip the noise.
  const cleaned = raw
    .replace(/^Firebase:\s*/i, "")
    .replace(/\s*\(([a-z-]+\/[a-z-]+)\)\.?$/i, "")
    .trim();

  return cleaned || fallback;
}

/**
 * Reads a fetch() Response from one of our API routes and throws an AppError
 * carrying the server's message. Returns the parsed JSON body on success.
 */
export async function readApiResponse(res, fallback = "The request failed.") {
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    throw new AppError(body?.error || `${fallback} (HTTP ${res.status})`);
  }

  return body ?? {};
}
