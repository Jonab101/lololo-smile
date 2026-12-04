

// ==========================================
// IAWBEG FIREBASE CONNECTION
// ==========================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAE45pPxu6g2wdv5loPKeReTyn5amOyAY8",
  authDomain: "iawbeg.firebaseapp.com",
  projectId: "iawbeg",
  storageBucket: "iawbeg.firebasestorage.app",
  messagingSenderId: "20944573985",
  appId: "1:20944573985:web:bae17ff67abe6281d17560"
};

const firebaseApp = initializeApp(firebaseConfig);

const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

const firebaseReady = setPersistence(
  auth,
  browserLocalPersistence
);

console.log("IAWBEG Firebase initialized successfully.");




import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAE45pPxu6g2wdv5loPKeReTyn5amOyAY8",
  authDomain: "iawbeg.firebaseapp.com",
  projectId: "iawbeg",
  storageBucket: "iawbeg.firebasestorage.app",
  messagingSenderId: "20944573985",
  appId: "1:20944573985:web:bae17ff67abe6281d17560"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

export const db = getFirestore(app);

export const authReady = setPersistence(
  auth,
  browserLocalPersistence
);

export default app;




export const CLOUDINARY_CONFIG = {
  cloudName: "kjdnenpl",
  apiKey: "446362738427721",
  uploadPreset: "ml_default"
};

// Signed uploads will be handled by a secure
// server-side function, not directly in this file.
export async function uploadBeneficiaryPhoto(file, idToken) {
  if (!file || !idToken) {
    throw new Error("Photo and authenticated user are required.");
  }

  const signatureResponse = await fetch(
    "/api/cloudinary-signature",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${idToken}`
      },
      body: JSON.stringify({
        folder: "iawbeg/beneficiaries"
      })
    }
  );

  if (!signatureResponse.ok) {
    throw new Error("Could not authorize photo upload.");
  }

  const signature = await signatureResponse.json();

  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", CLOUDINARY_CONFIG.apiKey);
  formData.append("timestamp", signature.timestamp);
  formData.append("signature", signature.signature);
  formData.append("folder", signature.folder);

  const uploadResponse = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CONFIG.cloudName}/image/upload`,
    {
      method: "POST",
      body: formData
    }
  );

  if (!uploadResponse.ok) {
    throw new Error("Photo upload failed.");
  }

  const result = await uploadResponse.json();

  return {
    imageUrl: result.secure_url,
    publicId: result.public_id
  };
}
