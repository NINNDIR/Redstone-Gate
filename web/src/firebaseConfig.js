import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";

// Read values from env. If they are missing, avoid calling initializeApp
const required =
  import.meta.env.VITE_FIREBASE_API_KEY &&
  import.meta.env.VITE_FIREBASE_PROJECT_ID;

let app = null;
let auth = null;
let firestore = null;
let database = null;

if (required) {
  const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
  };

  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    firestore = getFirestore(app);
    // Initialize Realtime Database if databaseURL is provided in config
    try {
      database = getDatabase(app);
    } catch (e) {
      // If RTDB isn't configured, leave database as null
      // eslint-disable-next-line no-console
      console.warn("Realtime Database not initialized:", e);
      database = null;
    }
  } catch (e) {
    // If initialization fails, log to console and keep exports as null to avoid breaking imports
    // eslint-disable-next-line no-console
    console.warn("Firebase initialization failed:", e);
    app = null;
    auth = null;
    firestore = null;
  }
} else {
  // eslint-disable-next-line no-console
  console.warn(
    "Firebase environment variables are missing (VITE_FIREBASE_API_KEY and/or VITE_FIREBASE_PROJECT_ID). Firebase has been disabled for local development."
  );
}

export { app, auth, firestore, database };

/*
  Where to replace placeholders:
  - Put your real Firebase values in `.env.local` using the names from `.env.local.example`.
  - Vite will expose them as `import.meta.env.VITE_...`.
*/
