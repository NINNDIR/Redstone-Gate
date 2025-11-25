import React, { useEffect, useState } from "react";
import { ref, onValue, set, remove } from "firebase/database";

export default function UsersPanel({ dbRT, isReady }) {
  const [accesos, setAccesos] = useState([]);
  const [editingUID, setEditingUID] = useState(null);
  const [formData, setFormData] = useState({ nombre: "", permiso: "user", activo: true });
  const [isAdding, setIsAdding] = useState(false);

  // Cargar accesos desde RTDB
  useEffect(() => {
    if (!dbRT || !isReady) return;

    const accesosRef = ref(dbRT, "/accesos");
    const unsubscribe = onValue(accesosRef, (snap) => {
      const val = snap.val();
      if (!val) {
        setAccesos([]);
        return;
      }

      const arr = Object.entries(val).map(([uid, data]) => ({
        uid,
        nombre: data.nombre || "",
        permiso: data.permiso || "user",
        activo: data.activo !== undefined ? data.activo : true,
      }));

      // Ordenar: primero los pendientes, luego por nombre
      arr.sort((a, b) => {
        const aPendiente = a.nombre === "PENDIENTE_REGISTRO";
        const bPendiente = b.nombre === "PENDIENTE_REGISTRO";
        if (aPendiente && !bPendiente) return -1;
        if (!aPendiente && bPendiente) return 1;
        return a.nombre.localeCompare(b.nombre);
      });

      setAccesos(arr);
    });

    return () => {
      try {
        unsubscribe();
      } catch (e) {
        // Silenciar errores
      }
    };
  }, [dbRT, isReady]);

  const handleEdit = (acceso) => {
    setEditingUID(acceso.uid);
    setFormData({
      nombre: acceso.nombre,
      permiso: acceso.permiso,
      activo: acceso.activo,
    });
    setIsAdding(false);
  };

  const handleAdd = () => {
    setEditingUID(null);
    setFormData({ nombre: "", permiso: "user", activo: true });
    setIsAdding(true);
  };

  const handleCancel = () => {
    setEditingUID(null);
    setIsAdding(false);
    setFormData({ nombre: "", permiso: "user", activo: true });
  };

  const handleSave = async () => {
    if (!dbRT || !isReady) return;

    if (!formData.nombre.trim()) {
      alert("El nombre es requerido");
      return;
    }

    const uid = editingUID || prompt("Ingrese el UID de la tarjeta RFID:");
    if (!uid || !uid.trim()) {
      if (!editingUID) setIsAdding(false);
      return;
    }

    try {
      const accesoRef = ref(dbRT, `/accesos/${uid.trim()}`);
      await set(accesoRef, {
        nombre: formData.nombre.trim(),
        permiso: formData.permiso,
        activo: formData.activo,
      });

      setEditingUID(null);
      setIsAdding(false);
      setFormData({ nombre: "", permiso: "user", activo: true });
    } catch (e) {
      console.error("Error al guardar acceso:", e);
      alert(`Error al guardar: ${e.message}`);
    }
  };

  const handleDelete = async (uid) => {
    if (!dbRT || !isReady) return;
    if (!confirm(`¿Está seguro de eliminar la tarjeta ${uid}?`)) return;

    try {
      const accesoRef = ref(dbRT, `/accesos/${uid}`);
      await remove(accesoRef);
    } catch (e) {
      console.error("Error al eliminar acceso:", e);
      alert(`Error al eliminar: ${e.message}`);
    }
  };

  const handleToggleActivo = async (acceso) => {
    if (!dbRT || !isReady) return;

    try {
      const accesoRef = ref(dbRT, `/accesos/${acceso.uid}`);
      await set(accesoRef, {
        ...acceso,
        activo: !acceso.activo,
      });
    } catch (e) {
      console.error("Error al cambiar estado:", e);
      alert(`Error: ${e.message}`);
    }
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
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-lg text-gray-800">Gestión de Tarjetas RFID</h3>
        {!isAdding && !editingUID && (
          <button
            onClick={handleAdd}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors shadow-md"
          >
            + Añadir Tarjeta
          </button>
        )}
      </div>

      {/* Formulario de Edición/Adición */}
      {(isAdding || editingUID) && (
        <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <h4 className="font-medium mb-3 text-gray-700">
            {editingUID ? "Editar Tarjeta" : "Nueva Tarjeta"}
          </h4>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nombre
              </label>
              <input
                type="text"
                value={formData.nombre}
                onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Nombre del usuario"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Permiso
              </label>
              <select
                value={formData.permiso}
                onChange={(e) => setFormData({ ...formData, permiso: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
              >
                <option value="user">Usuario</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="activo"
                checked={formData.activo}
                onChange={(e) => setFormData({ ...formData, activo: e.target.checked })}
                className="w-4 h-4 text-green-600 border-gray-300 rounded focus:ring-green-500"
              />
              <label htmlFor="activo" className="text-sm font-medium text-gray-700">
                Tarjeta Activa
              </label>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
              >
                Guardar
              </button>
              <button
                onClick={handleCancel}
                className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lista de Tarjetas */}
      <div className="overflow-x-auto">
        <table className="w-full bg-white rounded-lg shadow-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                UID
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                Nombre
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                Permiso
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                Estado
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {accesos.length === 0 ? (
              <tr>
                <td colSpan="5" className="px-4 py-8 text-center text-gray-500">
                  No hay tarjetas registradas
                </td>
              </tr>
            ) : (
              accesos.map((acceso) => {
                const isPendiente = acceso.nombre === "PENDIENTE_REGISTRO";
                return (
                  <tr
                    key={acceso.uid}
                    className={`hover:bg-gray-50 ${
                      isPendiente ? "bg-yellow-50 border-l-4 border-yellow-400" : ""
                    }`}
                  >
                    <td className="px-4 py-3 text-sm font-mono text-gray-900">
                      {acceso.uid}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-900">
                      <span className="font-medium">
                        {acceso.nombre}
                        {isPendiente && (
                          <span className="ml-2 px-2 py-1 text-xs bg-yellow-200 text-yellow-800 rounded-full">
                            PENDIENTE
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${
                          acceso.permiso === "admin"
                            ? "bg-purple-100 text-purple-800"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {acceso.permiso}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <button
                        onClick={() => handleToggleActivo(acceso)}
                        className={`px-2 py-1 rounded-full text-xs font-medium transition-colors ${
                          acceso.activo
                            ? "bg-green-100 text-green-800 hover:bg-green-200"
                            : "bg-red-100 text-red-800 hover:bg-red-200"
                        }`}
                      >
                        {acceso.activo ? "Activa" : "Inactiva"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleEdit(acceso)}
                          className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors text-xs"
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => handleDelete(acceso.uid)}
                          className="px-3 py-1 bg-red-500 text-white rounded hover:bg-red-600 transition-colors text-xs"
                        >
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
