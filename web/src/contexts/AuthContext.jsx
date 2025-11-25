import React, { createContext, useContext, useEffect, useState } from "react";
import { auth, firestore } from "../firebaseConfig";
import {
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { doc, getDoc, setDoc, collection, getDocs } from "firebase/firestore";

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // If Firebase isn't configured (auth is null) avoid calling SDK functions
    if (!auth || !firestore) {
      setUser(null);
      setRole(null);
      setLoading(false);
      return () => {};
    }

    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const userDoc = doc(firestore, "users", u.uid);
        const snap = await getDoc(userDoc);
        const data = snap.exists() ? snap.data() : null;
        setRole(data?.role ?? "user");
      } else {
        setRole(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  async function signIn(email, password) {
    if (!auth) throw new Error("Firebase no está configurado");
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } finally {
      setLoading(false);
    }
  }

  async function signUp(email, password, customRole = "user") {
    // Admin UI will call this to create new users
    if (!auth || !firestore) throw new Error("Firebase no está configurado");
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    // create Firestore doc for role
    const udoc = doc(firestore, "users", cred.user.uid);
    await setDoc(udoc, { email, role: customRole });
    return cred;
  }

  async function signOut() {
    if (!auth) return;
    await fbSignOut(auth);
    setUser(null);
    setRole(null);
  }

  const value = {
    user,
    role,
    loading,
    signIn,
    signOut,
    signUp,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
