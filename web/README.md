# RedstoneGate - Panel Web (React + Vite + Tailwind + Firebase)

Proyecto SPA para control de acceso RFID. Esta plantilla incluye autenticación por Firebase, roles (user/admin), páginas protegidas y panel admin con gestión de usuarios y tarjetas RFID (simulado).

Quick start

1. Copia `.env.local.example` a `.env.local` y completa las variables `VITE_FIREBASE_*` con tus credenciales de Firebase.
2. Instala dependencias:

```powershell
npm install
```

3. Ejecuta en desarrollo:

```powershell
npm run dev
```

Dónde poner las credenciales

- Rellenar `.env.local` con los mismos nombres que `.env.local.example`.
- Los valores se consumen en `src/firebaseConfig.js` a través de `import.meta.env.VITE_...`.

Notas de seguridad

- NO subas `.env.local` al repositorio.
- Para cambios de rol y operaciones sensibles, implemente reglas en el servidor o Cloud Functions. Reglas de ejemplo: `FIREBASE_SECURITY_RULES.txt`.
