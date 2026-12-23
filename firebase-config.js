// firebase-config.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyBJHmMOPPfZn7Ybkj1l0bUCe9EK-CY7YXc",
  authDomain: "blogs-129.firebaseapp.com",
  projectId: "blogs-129",
  storageBucket: "blogs-129.firebasestorage.app",
  messagingSenderId: "282994630718",
  appId: "1:282994630718:web:b8e62cc12808f87ba6f16f"
};

export const ADMIN_UID = "ktp9pLCiV5N36FzNl9qMVxWOsdf1";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Explicitly target the "default" database
export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true,
    useFetchStreams: false
  },
  "default"
);
