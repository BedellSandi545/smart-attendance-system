import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyCT9_ol6kOPUaj1Ay8K28Pxu_HGFP7u7_c",

  authDomain: "smartattendancesystemesp8266.firebaseapp.com",

  databaseURL:
    "https://smartattendancesystemesp8266-default-rtdb.firebaseio.com",

  projectId: "smartattendancesystemesp8266",

  storageBucket: "smartattendancesystemesp8266.firebasestorage.app",

  messagingSenderId: "53624616277",

  appId: "1:53624616277:web:dfb2edebee23218beeebdc",
};

// Primary app — used for the logged in admin session
const app =
  getApps().find((a) => a.name === "[DEFAULT]") ||
  initializeApp(firebaseConfig);

// Secondary app — used ONLY for creating new users without affecting admin session
const secondaryApp =
  getApps().find((a) => a.name === "secondary") ||
  initializeApp(firebaseConfig, "secondary");

export const auth = getAuth(app);
export const secondaryAuth = getAuth(secondaryApp);
export const db = getDatabase(app);
export default app;
