import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function Navbar() {
  const { user, role, signOut } = useAuth();
  const nav = useNavigate();

  async function handleSignOut() {
    await signOut();
    nav("/login");
  }

  return (
    <nav className="bg-white shadow p-4 flex items-center justify-between">
      <div className="flex items-center gap-4">
        <Link to="/user" className="font-bold">
          RedstoneGate
        </Link>
      </div>
      <div className="flex items-center gap-4">
        {user && role === "admin" && (
          <Link to="/admin" className="text-sm text-gray-700">
            Admin
          </Link>
        )}
        {user ? (
          <button onClick={handleSignOut} className="btn btn-danger">
            Cerrar Sesión
          </button>
        ) : (
          <Link to="/login" className="text-sm text-gray-700">
            Entrar
          </Link>
        )}
      </div>
    </nav>
  );
}
