import React from "react";

export default function LogsPanel({ logs, isReady }) {
  const renderLogItem = (l) => {
    const timeNum =
      l.timestamp && typeof l.timestamp === "number"
        ? l.timestamp
        : l.timestamp && l.timestamp.seconds
        ? l.timestamp.seconds * 1000
        : l.timestamp && l.timestamp._seconds
        ? l.timestamp._seconds * 1000
        : 0;

    const dateStr = timeNum ? new Date(timeNum).toLocaleString() : "-";

    const result = l.result ?? l.eventType ?? "EVENTO DESCONOCIDO";
    const usuario = l.user ?? l.usuario ?? l.uid ?? "Usuario/UID desconocido";
    const puerta = l.door ?? l.puerta ?? "N/A";

    const badgeClass = result.includes("PERMITIDO") || result.includes("PERMITIDO")
      ? "text-green-800 bg-green-50 border-green-200"
      : result.includes("DENEGADO") || result.includes("DENEGADO")
      ? "text-red-800 bg-red-50 border-red-200"
      : "text-gray-800 bg-gray-50 border-gray-200";

    return (
      <tr
        key={l.id}
        className={`border-b ${badgeClass} hover:bg-opacity-80 transition-colors`}
      >
        <td className="px-4 py-3 text-sm font-medium">{usuario}</td>
        <td className="px-4 py-3 text-sm">{puerta}</td>
        <td className="px-4 py-3 text-sm">
          <span className="font-semibold">{result}</span>
        </td>
        <td className="px-4 py-3 text-xs text-gray-600">{dateStr}</td>
      </tr>
    );
  };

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
        Registro de Eventos en Tiempo Real
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full bg-white rounded-lg shadow-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                Usuario/UID
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                Puerta
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                Resultado
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                Fecha/Hora
              </th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td colSpan="4" className="px-4 py-8 text-center text-gray-500">
                  No hay logs recientes
                </td>
              </tr>
            ) : (
              logs.map(renderLogItem)
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
