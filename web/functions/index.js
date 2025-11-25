const functions = require("firebase-functions");
const admin = require("firebase-admin");

// Initialize the Admin SDK. In Cloud Functions this will use the project's
// service account automatically.
// Initialize the Admin SDK synchronously. Cloud Functions provides the
// service account automatically when running in the environment.
admin.initializeApp();

/**
 * HTTP function `unlockDoor`.
 * Expects a POST with Authorization: Bearer <ID_TOKEN> header.
 * Verifies the ID token, then writes `"unlock"` to /doorState/command
 * in the Realtime Database so the ESP8266 can observe and act upon it.
 */
exports.unlockDoor = functions.https.onRequest(async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).send("Method Not Allowed");
    return;
  }

  const authHeader = req.get("Authorization") || req.get("authorization") || "";
  const match = authHeader.match(/^Bearer (.*)$/);
  if (!match) {
    res.status(401).json({ error: "Missing or invalid Authorization header" });
    return;
  }

  const idToken = match[1];
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    // Optional: you can check decoded.uid or custom claims here
    // e.g. if (decoded.uid !== expected) return res.status(403).send('Forbidden')

    // Write the command 'unlock' (boolean true) to Realtime Database path /comandos/unlock
    await admin.database().ref("/comandos/unlock").set(true);

    console.log("Comando 'unlock' enviado a RTDB por usuario: " + decoded.uid);

    res.status(200).json({ ok: true, uid: decoded.uid });
  } catch (err) {
    console.error("unlockDoor error:", err);
    res.status(401).json({ error: "Invalid ID token", details: String(err) });
  }
});
