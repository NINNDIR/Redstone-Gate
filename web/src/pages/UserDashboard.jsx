import React, { useEffect, useState } from "react";
import Navbar from "../components/Navbar";
import { auth, firestore } from "../firebaseConfig";
import { getIdToken } from "firebase/auth";
import { collection, query, where, orderBy, getDocs } from "firebase/firestore";
import { useAuth } from "../contexts/AuthContext";

export default function UserDashboard() {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  const [logs, setLogs] = useState([]);
  const [isUnlocking, setIsUnlocking] = useState(false);

  useEffect(() => {
    if (!user) return;
    async function load() {
      const q = query(
        collection(firestore, "logs"),
        where("userId", "==", user.uid),
        orderBy("timestamp", "desc")
      );
      const snap = await getDocs(q);
      setLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }
    load();
  }, [user]);

  async function handleUnlock() {
    if (!user) {
      setStatus("No autenticado");
      setTimeout(() => setStatus(""), 3000);
      return;
    }

    setIsUnlocking(true);
    setStatus("Intentando abrir...");
    try {
      const token = await getIdToken(auth.currentUser, /* forceRefresh */ true);

      const resp = await fetch("/api/unlock", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId: user.uid }),
      });

      if (!resp.ok) {
        const text = await resp.text().catch(() => "");
        throw new Error(`Server returned ${resp.status} ${text}`);
      }

      setStatus("Puerta abierta.");
    } catch (e) {
      setStatus("Error abriendo: " + e.message);
    } finally {
      setIsUnlocking(false);
      setTimeout(() => setStatus(""), 3000);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="p-4 max-w-3xl mx-auto">
        <section className="text-center py-8">
          <button
            onClick={handleUnlock}
            disabled={isUnlocking}
            className="w-56 h-56 rounded-full btn-primary flex items-center justify-center mx-auto text-2xl shadow-lg disabled:opacity-60"
          >
            {isUnlocking ? "Abriendo..." : "Abrir Puerta"}
          </button>
          {status && <div className="mt-4 text-gray-700">{status}</div>}
        </section>

        <section className="bg-white p-4 rounded shadow mt-6">
          <h2 className="font-bold mb-2">Mis Logs</h2>
          {logs.length === 0 && (
            <p className="text-sm text-gray-500">No hay logs.</p>
          )}
          <ul>
            {logs.map((l) => (
              <li key={l.id} className="py-2 border-b">
                <div className="text-sm text-gray-600">
                  {new Date(
                    l.timestamp?.toDate?.() ?? Date.now()
                  ).toLocaleString()}
                </div>
                <div className="font-medium">{l.eventType}</div>
                <div className="text-sm text-gray-500">{l.location}</div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
