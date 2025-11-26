import React, { useEffect, useState } from "react";
import {
  ref,
  onValue,
  set,
  push,
} from "firebase/database";
import { signOut } from "firebase/auth";
import { auth, database as dbRT } from "../firebaseConfig";
import { useNavigate } from "react-router-dom";

export default function UserDashboard() {
  const nav = useNavigate();
  const [isSendingUnlock, setIsSendingUnlock] = useState(false);
  const [unlockStatus, setUnlockStatus] = useState("");
  // dbRT y auth vienen importados
  const [userId, setUserId] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [logs, setLogs] = useState([]);
  const [estadoPuerta, setEstadoPuerta] = useState(null);

  // --- LOGIC COPIED AND ADAPTED FROM AdminDashboard.jsx ---

  // 1. Hook para verificar autenticación
  useEffect(() => {
    if (!auth) return;
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user) {
        setUserId(user.uid);
        setIsAuthReady(true);
      } else {
        setUserId(null);
        setIsAuthReady(false);
        nav("/login");
      }
    });
    return () => unsubscribe();
  }, [nav]);

  // 2. Hook para suscribirse a los logs de RTDB
  useEffect(() => {
    if (!dbRT || !isAuthReady) return;

    const logsRef = ref(dbRT, "/logs");
    const unsubscribe = onValue(logsRef, (snap) => {
      const val = snap.val();
      if (!val) {
        setLogs([]);
        return;
      }

      const arr = Object.entries(val).map(([id, v]) => ({ id, ...v }));
      const getTime = (item) => {
        const t = item.timestamp ?? item.time ?? item.ts ?? 0;
        if (t && typeof t === "object") {
          if (t.seconds) return t.seconds * 1000;
          if (t._seconds) return t._seconds * 1000;
        }
        if (typeof t === "number") return t;
        return 0;
      };

      arr.sort((a, b) => getTime(b) - getTime(a));
      setLogs(arr);
    });

    return () => unsubscribe();
  }, [dbRT, isAuthReady]);

  // 2.1 Hook para suscribirse al estado de la puerta
  useEffect(() => {
    if (!dbRT || !isAuthReady) return;

    const estadoPuertaRef = ref(dbRT, "/dispositivos/lector_principal/estado_puerta");
    const unsubscribe = onValue(estadoPuertaRef, (snap) => {
      const val = snap.val();
      setEstadoPuerta(val || null);
    });

    return () => unsubscribe();
  }, [dbRT, isAuthReady]);

  // 4. Función para enviar el comando de unlock
  async function enviarComandoUnlock() {
    if (!dbRT) throw new Error("DB no lista");
    const unlockRef = ref(dbRT, "/comandos/unlock");
    // Usar Date.now() / 1000 para obtener un timestamp en SEGUNDOS
    const timestamp = Math.floor(Date.now() / 1000);
    await set(unlockRef, timestamp);
    return timestamp;
  }

  // 5. Lógica del Botón "Abrir Puerta"
  async function handleUnlock() {
    if (!dbRT || !userId || userId === "AUTH_ERROR") {
      setUnlockStatus("Error de conexión");
      return;
    }
    if (isSendingUnlock) return;

    setIsSendingUnlock(true);
    setUnlockStatus("Abriendo...");

    try {
      const timestamp = await enviarComandoUnlock();

      let nombreUsuario = "Usuario Web";
      if (auth && auth.currentUser) {
        nombreUsuario = auth.currentUser.email || auth.currentUser.displayName || "Usuario Web";
      }

      const logsRef = ref(dbRT, "/logs");
      const nuevoLogRef = push(logsRef);
      await set(nuevoLogRef, {
        uid: userId,
        usuario: nombreUsuario,
        resultado: "APERTURA_USUARIO",
        timestamp: timestamp,
      });

      setUnlockStatus("¡Comando Enviado!");
    } catch (e) {
      console.error(e);
      setUnlockStatus("Error al abrir");
    } finally {
      setIsSendingUnlock(false);
      setTimeout(() => setUnlockStatus(""), 3000);
    }
  }

  const isReady = !!dbRT && !!auth && isAuthReady && !!userId && userId !== "AUTH_ERROR";

  async function handleLogout() {
    if (auth) {
      try {
        await signOut(auth);
        nav("/login");
      } catch (error) {
        console.error("Error al cerrar sesión:", error);
      }
    }
  }

  // --- UI REDESIGN ---

  return (
    <div className="min-h-screen bg-gray-100 font-sans text-gray-900">
      {/* Navbar Simplificado (Estilo Admin) */}
      <nav className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold">
                R
              </div>
              <span className="font-bold text-xl tracking-tight text-gray-800">Redstone Gate User</span>
            </div>
            <div className="flex items-center gap-4">
              <div className="hidden md:flex flex-col items-end">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Estado del Sistema</span>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${isReady ? 'bg-green-500' : 'bg-red-500'}`}></span>
                  <span className="text-sm font-medium text-gray-700">{isReady ? "Conectado" : "Desconectado"}</span>
                </div>
              </div>
              <div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-500 text-xs font-mono border border-gray-300">
                {userId ? userId.substring(0, 2).toUpperCase() : "??"}
              </div>
              <button
                onClick={handleLogout}
                className="text-sm font-medium text-gray-500 hover:text-red-600 transition-colors"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-3xl mx-auto px-4 py-8">

        {/* Big Unlock Button Section */}
        <section className="flex flex-col items-center justify-center py-12">
          <div className="relative group">
            {/* Glow Effect */}
            <div className={`absolute -inset-1 bg-gradient-to-r from-blue-600 to-cyan-600 rounded-full blur opacity-25 group-hover:opacity-50 transition duration-1000 group-hover:duration-200 ${isSendingUnlock ? 'animate-pulse' : ''}`}></div>

            <button
              onClick={handleUnlock}
              disabled={isSendingUnlock || !isReady}
              className="relative w-64 h-64 rounded-full bg-white border-4 border-blue-50 shadow-xl flex flex-col items-center justify-center transition-transform transform active:scale-95 disabled:opacity-80 disabled:cursor-not-allowed hover:border-blue-100"
            >
              {isSendingUnlock ? (
                <div className="flex flex-col items-center gap-2 animate-pulse">
                  <svg className="animate-spin h-10 w-10 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span className="text-blue-600 font-bold text-lg">Abriendo...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className={`p-4 rounded-full ${estadoPuerta === 'ABIERTA' ? 'bg-green-100 text-green-600' : 'bg-blue-50 text-blue-600'}`}>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11.542 18.257a1.125 1.125 0 01-1.59 0l-.708-.708a1.125 1.125 0 010-1.59l.707-.707 3.536-3.536a6.002 6.002 0 01-2.486-4.665A6 6 0 1121 9z" />
                    </svg>
                  </div>
                  <span className="text-2xl font-bold text-gray-800">Abrir Puerta</span>
                  {estadoPuerta && (
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full ${estadoPuerta === 'ABIERTA' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                      {estadoPuerta}
                    </span>
                  )}
                </div>
              )}
            </button>
          </div>

          <div className="h-8 mt-6">
            {unlockStatus && (
              <span className={`text-lg font-medium animate-fade-in ${unlockStatus.includes("Error") ? "text-red-600" : "text-blue-600"
                }`}>
                {unlockStatus}
              </span>
            )}
          </div>
        </section>

        {/* Logs Section */}
        <section className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
            <h2 className="font-bold text-gray-800">Actividad Reciente</h2>
          </div>
          <div className="max-h-[400px] overflow-y-auto">
            {logs.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-sm">
                No hay registros recientes.
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {logs.map((log) => (
                  <li key={log.id} className="px-6 py-4 hover:bg-gray-50 transition-colors flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {log.usuario || "Usuario"}
                        </p>
                        <p className="text-xs text-gray-500">
                          {log.resultado || "Evento"}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-gray-400 font-mono">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

      </main>
    </div>
  );
}
