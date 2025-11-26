import React, { useEffect, useState } from "react";
import {
  ref,
  onValue,
  set, // NECESARIO para escribir el comando de unlock
  push, // NECESARIO para añadir logs
} from "firebase/database";
import { signOut } from "firebase/auth";
import { auth, database as dbRT } from "../firebaseConfig";
import { useNavigate } from "react-router-dom";
import UsersPanel from "./admin/UsersPanel";
import RFIDPanel from "./admin/RFIDPanel";
import LogsPanel from "./admin/LogsPanel";

export default function AdminDashboard() {
  const nav = useNavigate();
  const [tab, setTab] = useState("users");
  const [isSendingUnlock, setIsSendingUnlock] = useState(false);
  const [unlockStatus, setUnlockStatus] = useState("");
  // dbRT y auth vienen importados directamente
  const [userId, setUserId] = useState(null); // ID del usuario autenticado
  const [isAuthReady, setIsAuthReady] = useState(false); // Estado de autenticación completada
  const [logs, setLogs] = useState([]);
  const [estadoPuerta, setEstadoPuerta] = useState(null); // Estado de la puerta
  const [modoOperacion, setModoOperacion] = useState(null); // Modo de operación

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
        nav("/login"); // Redirigir si no hay usuario
      }
    });
    return () => unsubscribe();
  }, [nav]);

  // 2. Hook para suscribirse a los logs de RTDB
  // CRÍTICO: Solo se ejecuta después de que la autenticación esté lista
  useEffect(() => {
    if (!dbRT || !isAuthReady) {
      console.log("Esperando autenticación antes de conectar listeners de logs...");
      return; // Esperar a que la base de datos y autenticación estén listas
    }

    console.log("Conectando listener de logs...");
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
        // Manejar objetos de timestamp de Firestore
        if (t && typeof t === "object") {
          if (t.seconds) return t.seconds * 1000;
          if (t._seconds) return t._seconds * 1000;
        }
        // Manejar timestamp numérico
        if (typeof t === "number") return t;
        return 0;
      };

      arr.sort((a, b) => getTime(b) - getTime(a));
      setLogs(arr);
      console.log("Logs actualizados:", arr.length, "registros");
    });

    return () => {
      try {
        unsubscribe();
        console.log("Listener de logs desconectado");
      } catch (e) {
        // Silenciar errores de desuscripción
      }
    };
  }, [dbRT, isAuthReady]); // Dependencia: Se ejecuta cuando dbRT e isAuthReady están listos

  // 2.1 Hook para suscribirse al estado de la puerta
  // CRÍTICO: Solo se ejecuta después de que la autenticación esté lista
  useEffect(() => {
    if (!dbRT || !isAuthReady) {
      console.log("Esperando autenticación antes de conectar listener de estado de puerta...");
      return;
    }

    console.log("Conectando listener de estado de puerta...");
    const estadoPuertaRef = ref(dbRT, "/dispositivos/lector_principal/estado_puerta");
    const unsubscribe = onValue(estadoPuertaRef, (snap) => {
      const val = snap.val();
      setEstadoPuerta(val || null);
      console.log("Estado de puerta actualizado:", val);
    });

    return () => {
      try {
        unsubscribe();
        console.log("Listener de estado de puerta desconectado");
      } catch (e) {
        // Silenciar errores de desuscripción
      }
    };
  }, [dbRT, isAuthReady]);

  // 2.2 Hook para suscribirse al modo de operación
  // CRÍTICO: Solo se ejecuta después de que la autenticación esté lista
  useEffect(() => {
    if (!dbRT || !isAuthReady) {
      console.log("Esperando autenticación antes de conectar listener de modo de operación...");
      return;
    }

    console.log("Conectando listener de modo de operación...");
    const modoOperacionRef = ref(dbRT, "/dispositivos/lector_principal/modo_operacion");
    const unsubscribe = onValue(modoOperacionRef, (snap) => {
      const val = snap.val();
      setModoOperacion(val || null);
      console.log("Modo de operación actualizado:", val);
    });

    return () => {
      try {
        unsubscribe();
        console.log("Listener de modo de operación desconectado");
      } catch (e) {
        // Silenciar errores de desuscripción
      }
    };
  }, [dbRT, isAuthReady]);

  // 3. Función para cambiar el modo de operación
  async function handleCambiarModo() {
    if (!dbRT || !userId || userId === "AUTH_ERROR") {
      setUnlockStatus("Error: Base de datos o autenticación no lista.");
      return;
    }

    const nuevoModo = modoOperacion === "ACCESO" ? "REGISTRO" : "ACCESO";
    const modoRef = ref(dbRT, "/dispositivos/lector_principal/modo_operacion");

    try {
      await set(modoRef, nuevoModo);
      setUnlockStatus(`Modo cambiado a: ${nuevoModo}`);
    } catch (e) {
      const errMsg = e?.message || "Fallo desconocido al cambiar modo.";
      console.error("Error al cambiar modo:", e);
      setUnlockStatus(`Error: ${errMsg}`);
    } finally {
      setTimeout(() => setUnlockStatus(""), 3000);
    }
  }

  // 4. Función para enviar el comando de unlock al ESP8266
  // CRÍTICO: Usa Date.now() para escribir un valor numérico único y positivo
  // En Firebase Realtime Database v9, no hay serverTimestamp() como en Firestore
  // Date.now() genera un timestamp único en milisegundos que el ESP8266 puede detectar
  async function enviarComandoUnlock() {
    if (!dbRT) {
      throw new Error("Base de datos no inicializada");
    }

    const unlockRef = ref(dbRT, "/comandos/unlock");

    // Usar Date.now() / 1000 para obtener un timestamp en SEGUNDOS
    // Esto evita el desbordamiento de enteros en el ESP8266 (32-bit)
    const timestamp = Math.floor(Date.now() / 1000);
    await set(unlockRef, timestamp);

    console.log("SUCCESS: Comando de unlock enviado con timestamp:", timestamp);
    return timestamp; // Retornar el timestamp para usarlo en el log
  }

  // 5. Lógica del Botón "Abrir Puerta" (Unlock) - Simplificada para una sola llamada
  async function handleUnlock() {
    // Validaciones iniciales
    if (!dbRT || !userId || userId === "AUTH_ERROR") {
      setUnlockStatus("Error: Base de datos o autenticación no lista.");
      console.error("Unlock Error: dbRT o userId (", userId, ") faltan.");
      return;
    }

    // Prevenir múltiples llamadas simultáneas
    if (isSendingUnlock) {
      console.warn("Intento de unlock ignorado: ya hay una operación en curso");
      return;
    }

    setIsSendingUnlock(true);
    setUnlockStatus("Enviando comando...");

    console.log("--- DEBUG RTDB WRITE ---");
    console.log(`Usuario autenticado (UID): ${userId}`);
    console.log("--------------------------");

    try {
      // SOLO UNA LLAMADA a enviarComandoUnlock
      // Esta función retorna el timestamp usado para el comando
      const timestamp = await enviarComandoUnlock();

      // Obtener nombre de usuario si está disponible
      let nombreUsuario = "Web App";
      if (auth && auth.currentUser) {
        nombreUsuario = auth.currentUser.email || auth.currentUser.displayName || "Web App";
      }

      // Añadir registro en /logs inmediatamente después de enviar el comando
      // Usar el mismo timestamp que se envió al comando
      const logsRef = ref(dbRT, "/logs");
      const nuevoLogRef = push(logsRef);
      await set(nuevoLogRef, {
        uid: "WEB_APP_USER",
        usuario: nombreUsuario,
        resultado: "COMANDO_APERTURA_WEB",
        timestamp: timestamp, // Mismo timestamp que se envió al comando
      });

      console.log("SUCCESS: Log añadido a /logs con usuario:", nombreUsuario, "timestamp:", timestamp);

      // Muestra el ID de usuario
      setUnlockStatus(
        `Comando enviado por ${String(userId).substring(0, 8)}...`
      );
    } catch (e) {
      // ESTE CATCH ES CLAVE: Muestra el error real de Firebase si la escritura falla.
      const errMsg = e?.message || "Fallo desconocido al escribir.";
      console.error("FATAL RTDB WRITE ERROR:", e);
      setUnlockStatus(`Error de escritura: ${errMsg}. ¿Reglas de Seguridad?`);
    } finally {
      setIsSendingUnlock(false);
      // Damos más tiempo para leer el estado de error/éxito
      setTimeout(() => setUnlockStatus(""), 5000);
    }
  }

  // 6. Función para cerrar sesión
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


  // isReady ahora también depende de isAuthReady
  const isReady = !!dbRT && !!auth && isAuthReady && !!userId && userId !== "AUTH_ERROR";

  return (
    <div className="min-h-screen bg-gray-100 font-sans text-gray-900">
      {/* Navbar Simplificado */}
      <nav className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold">
                R
              </div>
              <span className="font-bold text-xl tracking-tight text-gray-800">Redstone Gate Admin</span>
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* Header Section */}
        <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Panel de Control</h1>
            <p className="text-gray-500 mt-1">Gestiona el acceso y monitorea el estado en tiempo real.</p>
          </div>

          <div className="flex items-center gap-3">
            {unlockStatus && (
              <div className={`px-4 py-2 rounded-lg text-sm font-medium animate-fade-in ${unlockStatus.includes("Error") ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"
                }`}>
                {unlockStatus}
              </div>
            )}
            <button
              id="btn-unlock"
              onClick={handleUnlock}
              disabled={isSendingUnlock || !isReady}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white font-bold shadow-lg shadow-red-500/30 transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:shadow-none"
            >
              {isSendingUnlock ? (
                <>
                  <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Enviando...</span>
                </>
              ) : (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                  </svg>
                  <span>Abrir Puerta Remoto</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Status Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* Card Estado Puerta */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex items-center justify-between relative overflow-hidden group">
            <div className="absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-gray-50 to-transparent opacity-50"></div>
            <div>
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-1">Estado de la Puerta</h3>
              <div className="flex items-center gap-3">
                <span className={`text-3xl font-bold ${estadoPuerta === "ABIERTA" ? "text-green-600" : estadoPuerta === "CERRADA" ? "text-red-600" : "text-gray-400"
                  }`}>
                  {estadoPuerta || "Desconocido"}
                </span>
              </div>
            </div>
            <div className={`w-12 h-12 rounded-full flex items-center justify-center ${estadoPuerta === "ABIERTA" ? "bg-green-100 text-green-600" : estadoPuerta === "CERRADA" ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-400"
              }`}>
              {estadoPuerta === "ABIERTA" ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              )}
            </div>
          </div>

          {/* Card Modo Operación */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex items-center justify-between relative overflow-hidden">
            <div className="absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-gray-50 to-transparent opacity-50"></div>
            <div>
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-1">Modo de Operación</h3>
              <div className="flex items-center gap-3">
                <span className="text-3xl font-bold text-gray-800">
                  {modoOperacion || "Desconocido"}
                </span>
              </div>
            </div>
            <button
              onClick={handleCambiarModo}
              disabled={!isReady || !modoOperacion}
              className="px-4 py-2 rounded-lg bg-blue-50 text-blue-600 font-semibold text-sm hover:bg-blue-100 transition-colors border border-blue-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cambiar a {modoOperacion === "ACCESO" ? "REGISTRO" : "ACCESO"}
            </button>
          </div>
        </div>

        {/* Main Content Tabs */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden min-h-[500px]">
          <div className="border-b border-gray-200 px-6 py-4 flex items-center gap-4 bg-gray-50/50">
            {["users", "rfid", "logs"].map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${tab === t
                  ? "bg-white text-blue-600 shadow-sm ring-1 ring-gray-200"
                  : "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                  }`}
              >
                {t === "users" && "Usuarios"}
                {t === "rfid" && "Tarjetas RFID"}
                {t === "logs" && "Historial de Logs"}
              </button>
            ))}
          </div>

          <div className="p-6">
            {tab === "users" && <UsersPanel dbRT={dbRT} isReady={isReady} />}
            {tab === "rfid" && <RFIDPanel dbRT={dbRT} isReady={isReady} />}
            {tab === "logs" && <LogsPanel logs={logs} isReady={isReady} />}
          </div>
        </div>

      </main>
    </div>
  );
}
