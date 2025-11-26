import React, { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useNavigate } from "react-router-dom";

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loginType, setLoginType] = useState("user"); // "user" | "admin"
  const nav = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await signIn(email, password);
      nav(loginType === "admin" ? "/admin" : "/user");
    } catch (err) {
      setError("Credenciales incorrectas o error de conexión.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 to-gray-800 p-4">
      <div className="w-full max-w-md bg-white/10 backdrop-blur-lg border border-white/20 p-8 rounded-2xl shadow-2xl">
        <div className="flex flex-col items-center mb-8">
          {/* Logo Placeholder */}
          <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center mb-4 shadow-inner overflow-hidden">
            {/* Replace src with "/logo.png" when available */}
            <img src="/logo.png" alt="Logo" className="w-full h-full object-cover opacity-80" onError={(e) => e.target.style.display = 'none'} />
            <span className="text-white/50 text-xs absolute"></span>
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Bienvenido</h1>
          <p className="text-gray-400 text-sm mt-1">Control de Acceso Redstone</p>
        </div>

        {/* Selector de Tipo de Usuario */}
        <div className="flex bg-gray-900/50 p-1 rounded-xl mb-6 border border-gray-700">
          <button
            type="button"
            onClick={() => setLoginType("user")}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${loginType === "user"
              ? "bg-blue-600 text-white shadow-lg"
              : "text-gray-400 hover:text-gray-200"
              }`}
          >
            Usuario
          </button>
          <button
            type="button"
            onClick={() => setLoginType("admin")}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${loginType === "admin"
              ? "bg-blue-600 text-white shadow-lg"
              : "text-gray-400 hover:text-gray-200"
              }`}
          >
            Administrador
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="bg-red-500/20 border border-red-500/50 text-red-200 text-sm p-3 rounded-lg text-center">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300 ml-1">Email</label>
            <input
              type="email"
              required
              className="w-full bg-gray-900/50 border border-gray-600 text-white p-3 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all placeholder-gray-500"
              placeholder="usuario@ejemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300 ml-1">Contraseña</label>
            <input
              type="password"
              required
              className="w-full bg-gray-900/50 border border-gray-600 text-white p-3 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all placeholder-gray-500"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            disabled={isLoading}
            className="w-full bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white font-bold py-3 rounded-xl shadow-lg transform transition-all active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Iniciando...
              </span>
            ) : (
              "Ingresar"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
