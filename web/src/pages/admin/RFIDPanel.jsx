import React, { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";

export default function RFIDPanel({ dbRT, isReady }) {
  const [modoOperacion, setModoOperacion] = useState(null);
  const [accesosPendientes, setAccesosPendientes] = useState([]);
  const [totalAccesos, setTotalAccesos] = useState(0);

  // Suscribirse al modo de operación
  useEffect(() => {
    if (!dbRT || !isReady) return;

    const modoRef = ref(dbRT, "/dispositivos/lector_principal/modo_operacion");
    const unsubscribe = onValue(modoRef, (snap) => {
      setModoOperacion(snap.val() || null);
    });

    return () => {
      try {
        unsubscribe();
      } catch (e) {
        // Silenciar errores
      }
    };
  }, [dbRT, isReady]);

  // Suscribirse a accesos para contar pendientes
  useEffect(() => {
    if (!dbRT || !isReady) return;

    const accesosRef = ref(dbRT, "/accesos");
    const unsubscribe = onValue(accesosRef, (snap) => {
      const val = snap.val();
      if (!val) {
        setAccesosPendientes([]);
        setTotalAccesos(0);
        return;
      }

      const arr = Object.entries(val).map(([uid, data]) => ({
        uid,
        nombre: data.nombre || "",
        permiso: data.permiso || "user",
        activo: data.activo !== undefined ? data.activo : true,
      }));

      const pendientes = arr.filter((a) => a.nombre === "PENDIENTE_REGISTRO");
      setAccesosPendientes(pendientes);
      setTotalAccesos(arr.length);
    });

    return () => {
      try {
        unsubscribe();
      } catch (e) {
        // Silenciar errores
      }
    };
  }, [dbRT, isReady]);

  if (!isReady) {
    return (
      <div className="p-4 bg-white rounded-lg border border-gray-100">
        <p className="text-gray-600">Esperando conexión a Firebase...</p>
      </div>
    );
  }

  return (
    <div className="p-4 bg-white rounded-lg border border-gray-100">
      <h3 className="font-semibold text-lg text-gray-800 mb-4">
        Información del Sistema RFID
      </h3>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {/* Modo de Operación Actual */}
        <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
          <div className="text-sm font-medium text-blue-700 mb-1">
            Modo de Operación
          </div>
          <div className="text-2xl font-bold text-blue-900">
            {modoOperacion || "Desconocido"}
          </div>
          <div className="text-xs text-blue-600 mt-1">
            {modoOperacion === "ACCESO"
              ? "El lector verifica tarjetas registradas"
              : modoOperacion === "REGISTRO"
              ? "El lector registra nuevas tarjetas"
              : "Estado no disponible"}
          </div>
        </div>

        {/* Total de Tarjetas */}
        <div className="p-4 bg-green-50 rounded-lg border border-green-200">
          <div className="text-sm font-medium text-green-700 mb-1">
            Total de Tarjetas
          </div>
          <div className="text-2xl font-bold text-green-900">{totalAccesos}</div>
          <div className="text-xs text-green-600 mt-1">Registradas en el sistema</div>
        </div>

        {/* Tarjetas Pendientes */}
        <div className="p-4 bg-yellow-50 rounded-lg border border-yellow-200">
          <div className="text-sm font-medium text-yellow-700 mb-1">
            Pendientes de Registro
          </div>
          <div className="text-2xl font-bold text-yellow-900">
            {accesosPendientes.length}
          </div>
          <div className="text-xs text-yellow-600 mt-1">
            Requieren completar información
          </div>
        </div>
      </div>

      {/* Lista de Tarjetas Pendientes */}
      {accesosPendientes.length > 0 && (
        <div className="mt-6">
          <h4 className="font-medium text-gray-700 mb-3">
            Tarjetas Pendientes de Completar
          </h4>
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <p className="text-sm text-yellow-800 mb-3">
              Las siguientes tarjetas fueron detectadas en modo REGISTRO pero aún no
              tienen información completa. Ve al panel de Usuarios para completarlas.
            </p>
            <ul className="space-y-2">
              {accesosPendientes.map((acceso) => (
                <li
                  key={acceso.uid}
                  className="flex items-center justify-between p-2 bg-white rounded border border-yellow-300"
                >
                  <div>
                    <span className="font-mono text-sm font-medium text-gray-900">
                      {acceso.uid}
                    </span>
                    <span className="ml-2 px-2 py-1 text-xs bg-yellow-200 text-yellow-800 rounded-full">
                      PENDIENTE_REGISTRO
                    </span>
                  </div>
                  <div className="text-xs text-gray-500">
                    {acceso.activo ? "Activa" : "Inactiva"}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Información sobre Modos */}
      <div className="mt-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
        <h4 className="font-medium text-gray-700 mb-2">Información sobre Modos</h4>
        <div className="space-y-2 text-sm text-gray-600">
          <div>
            <span className="font-semibold">Modo ACCESO:</span> El ESP8266 verifica las
            tarjetas RFID contra la base de datos. Solo permite acceso a tarjetas
            registradas y activas.
          </div>
          <div>
            <span className="font-semibold">Modo REGISTRO:</span> El ESP8266 registra
            nuevas tarjetas automáticamente en la base de datos con el nombre
            "PENDIENTE_REGISTRO". Un administrador debe completar la información en el
            panel de Usuarios.
          </div>
        </div>
      </div>
    </div>
  );
}
