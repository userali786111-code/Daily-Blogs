import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyBJHmMOPPfZn7Ybkj1l0bUCe9EK-CY7YXc",
  authDomain: "blogs-129.firebaseapp.com",
  projectId: "blogs-129",
  storageBucket: "blogs-129.firebasestorage.app",
  messagingSenderId: "282994630718",
  appId: "1:282994630718:web:b8e62cc12808f87ba6f16f",
  measurementId: "G-FFQBSFSTZ5"
};

// Replace with your friend's exact User UID from Authentication -> Users
export const ADMIN_UID = "ktp9pLCiV5N36FzNl9qMVxWOsdf1";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);