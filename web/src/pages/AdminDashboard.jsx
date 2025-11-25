import React, { useEffect, useState } from "react";
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getDatabase,
  ref,
  onValue,
  set, // NECESARIO para escribir el comando de unlock
  push, // NECESARIO para añadir logs
} from "firebase/database";
import {
  getAuth, // NECESARIO para la autenticación
  signInWithCustomToken, // NECESARIO para usar el token inyectado
  signInAnonymously, // NECESARIO para fallback de autenticación
} from "firebase/auth";
import UsersPanel from "./admin/UsersPanel";
import RFIDPanel from "./admin/RFIDPanel";
import LogsPanel from "./admin/LogsPanel";

export default function AdminDashboard() {
  const [tab, setTab] = useState("users");
  const [isSendingUnlock, setIsSendingUnlock] = useState(false);
  const [unlockStatus, setUnlockStatus] = useState("");
  const [dbRT, setDbRT] = useState(null); // Instancia de Realtime Database
  const [auth, setAuth] = useState(null); // Instancia de Auth
  const [userId, setUserId] = useState(null); // ID del usuario autenticado
  const [isAuthReady, setIsAuthReady] = useState(false); // Estado de autenticación completada
  const [logs, setLogs] = useState([]);
  const [estadoPuerta, setEstadoPuerta] = useState(null); // Estado de la puerta
  const [modoOperacion, setModoOperacion] = useState(null); // Modo de operación

  // 1. Hook para inicializar Firebase RTDB y Auth
  useEffect(() => {
    // Si ya tenemos las instancias, salimos
    if (dbRT && auth) return;

    let app;
    let config = null;
    const authToken =
      typeof __initial_auth_token !== "undefined" ? __initial_auth_token : null;

    try {
      // 1.1 Intentar obtener la configuración global
      const configRaw =
        typeof __firebase_config !== "undefined"
          ? __firebase_config
          : typeof window.__firebase_config !== "undefined"
          ? window.__firebase_config
          : null;
      if (configRaw) {
        config =
          typeof configRaw === "string" ? JSON.parse(configRaw) : configRaw;
      }

      // 1.2 Intentar obtener la App de Firebase
      if (getApps().length > 0) {
        app = getApp();
      }

      // 1.3 Si no se pudo obtener, intentar inicializarla con la configuración
      if (!app && config && config.projectId) {
        app = initializeApp(config);
      }

      // 1.4 Si la App existe, obtener las instancias de RTDB y Auth
      if (app) {
        const database = getDatabase(app);
        const authentication = getAuth(app);

        setDbRT(database);
        setAuth(authentication);

        console.log(
          "Firebase App, RTDB, y Auth inicializados o reutilizados correctamente."
        );

        // 1.5 Manejar la Autenticación
        const unsubscribeAuth = authentication.onAuthStateChanged(
          async (user) => {
            if (!user) {
              try {
                let userCredential;
                if (authToken) {
                  console.log("Intentando autenticar con token personalizado...");
                  userCredential = await signInWithCustomToken(
                    authentication,
                    authToken
                  );
                  console.log("Autenticación con token exitosa:", userCredential.user.uid);
                } else {
                  console.log("Autenticando anónimamente...");
                  userCredential = await signInAnonymously(authentication);
                  console.log("Autenticación anónima exitosa:", userCredential.user.uid);
                }
                setUserId(userCredential.user.uid);
                setIsAuthReady(true); // Autenticación completada
                console.log("isAuthReady establecido en true");
              } catch (error) {
                console.error("Error durante el inicio de sesión:", error);
                setUserId("AUTH_ERROR");
                setUnlockStatus("Error de Auth: No se pudo iniciar sesión.");
                setIsAuthReady(false); // Autenticación falló
              }
            } else {
              console.log("Usuario ya autenticado:", user.uid);
              setUserId(user.uid);
              setIsAuthReady(true); // Usuario ya estaba autenticado
              console.log("isAuthReady establecido en true (usuario existente)");
            }
          }
        );

        return () => unsubscribeAuth(); // Cleanup del listener de auth
      } else {
        // Este es el punto de error si falla la config
        console.error(
          "FATAL: No se pudo obtener/inicializar Firebase App. Faltan credenciales o configuración."
        );
        setUnlockStatus("Error: Missing Firebase configuration.");
      }
    } catch (e) {
      console.error("Error crítico en inicialización de RTDB:", e);
      setUnlockStatus(`Error: ${e.message || "Fallo en RTDB init"}`);
    }
  }, [dbRT, auth]); // Dependencia en dbRT y auth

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
    
    // Usar Date.now() para obtener un timestamp numérico único y positivo
    // Esto garantiza un valor numérico positivo que el ESP8266 puede detectar como nuevo comando
    const timestamp = Date.now();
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


  // isReady ahora también depende de isAuthReady
  const isReady = !!dbRT && !!auth && isAuthReady && !!userId && userId !== "AUTH_ERROR";

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      {/* No se incluye Navbar aquí por simplicidad */}
      <main className="p-4 sm:p-6 max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold text-gray-800 mb-2">
          Panel de Administración de Acceso
        </h1>
        <p className="text-sm text-gray-500 mb-4">
          Estado:{" "}
          {dbRT
            ? isAuthReady
              ? userId
                ? userId === "AUTH_ERROR"
                  ? "Autenticación Fallida"
                  : "Conectado"
                : "Autenticando..."
              : "Esperando autenticación..."
            : "Configuración Fallida"}{" "}
          | UID:{" "}
          <span className="font-mono text-xs bg-gray-200 p-0.5 rounded">
            {userId || "N/A"}
          </span>
          {!isAuthReady && dbRT && (
            <span className="ml-2 text-yellow-600">⏳ Autenticando...</span>
          )}
        </p>

        {/* Controles de Pestañas y Botón de Apertura Remota */}
        <div className="flex flex-wrap gap-3 mb-6 p-3 bg-white shadow-lg rounded-xl items-center">
          <div className="flex gap-2">
            {["users", "rfid", "logs"].map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  tab === t
                    ? "bg-green-600 text-white shadow-md"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-3">
            {unlockStatus && (
              <span
                className={`text-sm font-semibold transition-opacity ${
                  unlockStatus.includes("Error")
                    ? "text-red-500"
                    : "text-gray-600"
                }`}
              >
                {unlockStatus}
              </span>
            )}
            <button
              id="btn-unlock"
              onClick={handleUnlock}
              disabled={isSendingUnlock || !isReady}
              className="px-5 py-2 rounded-lg bg-red-500 text-white font-bold transition-transform hover:scale-[1.02] disabled:opacity-60 disabled:cursor-not-allowed shadow-md hover:shadow-lg"
            >
              {isSendingUnlock ? "Enviando..." : "Abrir Puerta Remoto"}
            </button>
          </div>
        </div>

        {/* Panel de Dispositivo */}
        <section className="mb-6 bg-white p-5 rounded-xl shadow-lg border border-gray-100">
          <h2 className="font-bold text-lg text-gray-800 border-b pb-2 mb-4">
            Panel de Dispositivo
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Estado de la Puerta */}
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-600 mb-2">
                Estado de la Puerta
              </h3>
              <div className="flex items-center gap-3">
                <div
                  className={`w-4 h-4 rounded-full ${
                    estadoPuerta === "ABIERTA"
                      ? "bg-green-500"
                      : estadoPuerta === "CERRADA"
                      ? "bg-red-500"
                      : "bg-gray-400"
                  }`}
                ></div>
                <span className="text-lg font-bold text-gray-800">
                  {estadoPuerta || "Desconocido"}
                </span>
              </div>
            </div>

            {/* Modo de Operación */}
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-600 mb-2">
                Modo de Operación
              </h3>
              <div className="flex items-center gap-3">
                <span className="text-lg font-bold text-gray-800">
                  {modoOperacion || "Desconocido"}
                </span>
                <button
                  onClick={handleCambiarModo}
                  disabled={!isReady || !modoOperacion}
                  className="ml-auto px-4 py-2 text-sm rounded-lg bg-blue-500 text-white font-medium transition-transform hover:scale-[1.02] disabled:opacity-60 disabled:cursor-not-allowed shadow-md hover:shadow-lg"
                >
                  Cambiar a {modoOperacion === "ACCESO" ? "REGISTRO" : "ACCESO"}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Contenido del Panel Activo */}
        <div className="mb-6">
          {tab === "users" && <UsersPanel dbRT={dbRT} isReady={isReady} />}
          {tab === "rfid" && <RFIDPanel dbRT={dbRT} isReady={isReady} />}
          {tab === "logs" && <LogsPanel logs={logs} isReady={isReady} />}
        </div>

      </main>
    </div>
  );
}
