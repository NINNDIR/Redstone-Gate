// NOTE: The original firebaseUnlock logic was moved inline into index.html to avoid
// module loading / CDN issues. Keep a small safe shim here so any remaining imports
// in the codebase won't break the build. The shim delegates to `window.abrirPuertaRemota`
// if present.

async function abrirPuertaRemota() {
  if (
    typeof window !== "undefined" &&
    typeof window.abrirPuertaRemota === "function"
  ) {
    return await window.abrirPuertaRemota();
  }
  throw new Error(
    "abrirPuertaRemota no disponible (moved inline to index.html)"
  );
}

export { abrirPuertaRemota };
