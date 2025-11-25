#include <SPI.h>
#include <MFRC522.h>
#include <ESP8266WiFi.h>
#include <FirebaseESP8266.h> 
#include <Servo.h> 
#include <time.h> 

// -----------------------------------------------------
// --- 1. DATOS DE CONEXIÓN Y CONFIGURACIÓN ---
// -----------------------------------------------------

#define WIFI_SSID "NINNDIRS22Ultra" 
#define WIFI_PASSWORD "delnuevealuno" 

FirebaseConfig config;
FirebaseAuth auth;

const char* FIREBASE_HOST = "redstone-gate-default-rtdb.firebaseio.com";
// ** IMPORTANTE: REEMPLAZA ESTA CLAVE CON TU NUEVO SECRETO **
const char* FIREBASE_AUTH = "1SHE0UCXZ5chJ1zbMAItUFKx3bm1ak1VMvDd5y7Q"; 

// Servidores NTP para obtener la hora real
const char* ntpServer = "pool.ntp.org";
const long gmtOffset_sec = -18000; // -5 horas (CST) -> -5 * 3600 = -18000
const int daylightOffset_sec = 0; // Sin horario de verano

// -----------------------------------------------------
// --- 2. DEFINICIÓN DE PINES Y OBJETOS GLOBALES ---
// -----------------------------------------------------

// PINES RC522 (SPI)
#define SS_PIN 15 // D8 (GPIO 15) es Chip Select (CS)
#define RST_PIN 16 // D0 (GPIO 16) es Reset (RST)

// PIN para el SERVOMOTOR SG90 
#define SERVO_PIN 4 // D2 (GPIO 4) - Pin PWM 

// Objetos
MFRC522 rfid(SS_PIN, RST_PIN);
FirebaseData fbdo;
Servo myservo; 

// Variables de estado
String currentMode = "ACCESO"; 

// --- VARIABLES PARA LÓGICA NO BLOQUEANTE Y ESTADO DE PUERTA ---
// Bandera para disparar la apertura remota en loop()
bool remoteUnlockPending = false; 

// Bandera y tiempo para la gestión del temporizador de la puerta
bool isDoorOpen = false; // Estado actual de la puerta
unsigned long unlockStartTime = 0; // Momento en que se inició la apertura
// La puerta se cerrará 5 segundos después de abrirse
const long UNLOCK_DURATION_MS = 5000; 

// Variables para el Antirrebote (Debounce) No Bloqueante de RFID
unsigned long lastRfidRead = 0;
const long RFID_DEBOUNCE_MS = 1500; // 1.5 segundos de espera entre lecturas

// -----------------------------------------------------
// --- 3. DECLARACIONES ADELANTADAS Y CALLBACKS ---
// -----------------------------------------------------

String uidToHex(MFRC522::Uid uid);
// Modificamos enviarLog para usar el mismo patrón
void enviarLog(String uid, String usuario, String resultado);
// Función para iniciar la apertura, ahora también maneja el log de acceso
void startUnlock(String motivo, String uid = "WEB_APP", String usuario = "Web"); 

// CALLBACK DE STREAM: Maneja la lógica de comandos y modos de operación
void streamCallback(StreamData data) {

// -----------------------------------------------------------------
// LÓGICA 1: COMANDO DE DESBLOQUEO REMOTO (TIMESTAMP > 0)
// -----------------------------------------------------------------
// Solo actúa si es un LONG/INT/FLOAT y el valor es un timestamp válido (> 0)
if (data.dataPath() == "/comandos/unlock") {
 
 // Usamos floatData o intData para capturar cualquier valor numérico
 // Si la web escribe un float (e.g., 1764022387943.0), lo detecta.
 float commandVal = data.floatData(); 
 
 // Comprueba que el valor sea positivo, indicando un comando nuevo
 if (commandVal > 0) { 
 Serial.println("\n--- COMANDO DE APERTURA REMOTA RECIBIDO ---");
 Serial.printf("Valor de comando: %.0f\n", commandVal);
 
 // CRUCIAL: Marca el flag. La función startUnlock se ejecuta en loop().
 remoteUnlockPending = true;
 }
 
}

// -----------------------------------------------------------------
// LÓGICA 2: CAMBIO DE MODO DE OPERACIÓN
// -----------------------------------------------------------------
else if (data.dataPath() == "/dispositivos/lector_principal/modo_operacion" && data.dataType() == "string") {
 currentMode = data.stringData();
 Serial.printf("\n--- MODO CAMBIADO ---\nNuevo Modo: %s\n---------------------\n", currentMode.c_str());
}
}

// Función que maneja errores en el stream
void streamTimeoutCallback(bool timeout) {
if (timeout) {
 Serial.println("Stream Timeout, reconectando...");
}
}


// -----------------------------------------------------
// --- 4. CONFIGURACIÓN (SETUP) ---
// -----------------------------------------------------

void setup() {
Serial.begin(115200);
delay(500);

// 4.1. Inicialización de Hardware
SPI.begin();
rfid.PCD_Init();

// INICIALIZACIÓN DEL SERVOMOTOR SG90
myservo.attach(SERVO_PIN); 
myservo.write(0); // Posición inicial: 0 grados (cerrado)

Serial.println("------------------------------------");
Serial.println(" Iniciando Control de Acceso RFID/Firebase");
Serial.println("------------------------------------");


// 4.2. Inicialización de WiFi
Serial.print("Conectando a WiFi...");
WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
while (WiFi.status() != WL_CONNECTED) {
 delay(500);
 Serial.print(".");
}
Serial.println("\n✅ WiFi Conectado.");
Serial.print("IP: ");
Serial.println(WiFi.localIP());

// 4.3. Sincronización de Hora (NTP)
configTime(gmtOffset_sec, daylightOffset_sec, ntpServer);
Serial.println("✅ Sincronizando hora con NTP...");
time_t now = time(nullptr);
while (now < 1000) { 
 delay(500);
 now = time(nullptr);
}
Serial.println("✅ Hora sincronizada.");

// 4.4. Inicialización de Firebase
config.host = FIREBASE_HOST;
config.signer.tokens.legacy_token = FIREBASE_AUTH; 

Firebase.begin(&config, &auth); 
Firebase.reconnectWiFi(true); 

// 4.5. Streaming de datos: ESCUCHAMOS LA RAÍZ DE LA BD PARA CAPTURAR COMANDOS
if (!Firebase.beginStream(fbdo, "/")) {
 Serial.print("❌ Fallo al iniciar stream: ");
 Serial.println(fbdo.errorReason());
}

Firebase.setStreamCallback(fbdo, streamCallback, streamTimeoutCallback);

// Inicializar estados
enviarLog("SYSTEM", "ESP8266", "REINICIO");
Firebase.setString(fbdo, "/dispositivos/lector_principal/estado_puerta", "CERRADA");

Serial.println("------------------------------------");
Serial.println(" Acerca una tarjeta para comenzar...");
Serial.println("------------------------------------");
}

// -----------------------------------------------------
// --- 5. BUCLE PRINCIPAL (LOOP) ---
// -----------------------------------------------------

void loop() {

// A. MANTENER STREAM ACTIVO (CRÍTICO)
if (fbdo.streamTimeout()) {
 Serial.println("Stream Timeout, reconectando...");
 Firebase.beginStream(fbdo, "/"); 
}

// B. GESTIÓN DE LA PUERTA (TIMER NO BLOQUEANTE)

// B1. Si la puerta está abierta Y ha pasado la duración de UNLOCK_DURATION_MS, CERRAR
if (isDoorOpen && (millis() - unlockStartTime >= UNLOCK_DURATION_MS)) {
 
 myservo.write(0); // Cierra la puerta
 // CRÍTICO: Actualizar estado de Firebase
 Firebase.setString(fbdo, "/dispositivos/lector_principal/estado_puerta", "CERRADA");
 isDoorOpen = false; // Reinicia la bandera
 Serial.println("<<< Puerta Cerrada automáticamente. >>>");
 enviarLog("SYSTEM", "Gate", "CIERRE_AUTOMATICO"); // Log de cierre
}

// C. Lógica de Activación de Puerta Remota (Ejecución Segura en loop)
if (remoteUnlockPending) {
 
 // 1. Abrir la puerta y comenzar el temporizador (NO BLOQUEANTE)
 // startUnlock ahora maneja el log de APERTURA_REMOTO internamente.
 startUnlock("APERTURA_REMOTO", "WEB_APP", "Control Web"); 
 
 // 2. Limpiar la bandera.
 remoteUnlockPending = false; 

 // 3. CRUCIAL: Resetear el comando a 0 para esperar el siguiente (Usamos setFloat(0.0)
 if (Firebase.setFloat(fbdo, "/comandos/unlock", 0.0)) { 
 // Serial.println("Reseteo exitoso. Comando listo para la próxima apertura.");
 } else {
 Serial.print("ERROR al resetear /comandos/unlock: ");
 Serial.println(fbdo.errorReason());
 }
}

// D. Lógica de Lectura de Tarjeta RFID (Antirrebote No Bloqueante)

// 1. Verifica si ha pasado el tiempo mínimo desde la última lectura
if (millis() - lastRfidRead < RFID_DEBOUNCE_MS) {
 return; // Esperar
}

// 2. Si hay nueva tarjeta
if ( ! rfid.PICC_IsNewCardPresent() || ! rfid.PICC_ReadCardSerial()) {
 return;
}

// 3. Actualiza el tiempo de la última lectura
lastRfidRead = millis();

// Tarjeta leída con éxito
String uid = uidToHex(rfid.uid);
Serial.printf("\n--- Tarjeta Detectada. UID: %s. Modo: %s\n", uid.c_str(), currentMode.c_str());

// --- LÓGICA DE MODO DUAL ---

if (currentMode == "REGISTRO") {
 // Lógica de REGISTRO: SUBE LA TARJETA PENDIENTE A FIREBASE
 Serial.println("...En Modo REGISTRO. Subiendo UID a Firebase como PENDIENTE...");
 
 FirebaseJson json;
 json.add("nombre", "PENDIENTE_REGISTRO");
 
 // **MODIFICACIÓN CLAVE**: Se registra con permiso 'pending' e 'inactivo'
 json.add("permiso", "pending"); 
 json.add("activo", false); // Inactiva hasta que el Admin la configure
 
 time_t now = time(nullptr);
 json.add("creado_en", (long long)now * 1000); 

 if (Firebase.setJSON(fbdo, "/accesos/" + uid, json)) {
 Serial.println("Tarjeta registrada para su configuración en la Web.");
 enviarLog(uid, "Admin", "UID_REGISTRADO_PENDIENTE");
 } else {
 Serial.print("Error al registrar UID: ");
 Serial.println(fbdo.errorReason());
 }

} else { 
 
 // Lógica de ACCESO (RFID)
 Serial.println("...En Modo ACCESO. Verificando en Firebase...");
 
 if (Firebase.getString(fbdo, "/accesos/" + uid + "/permiso")) {
 String permiso = fbdo.stringData(); 
 
 String nombre = "Usuario Desconocido";
 if (Firebase.getString(fbdo, "/accesos/" + uid + "/nombre")) {
  nombre = fbdo.stringData();
 }

 // Comprueba si la tarjeta está activa y no es "pending"
 if (permiso.length() > 0 && permiso != "pending") { 
  if (Firebase.getBool(fbdo, "/accesos/" + uid + "/activo") && fbdo.boolData()) {
  Serial.print("Acceso concedido para: ");
  Serial.println(nombre);
  
  // Llama a la función que ahora maneja el log de acceso
  startUnlock("ACCESO_PERMITIDO", uid, nombre); 
  
  } else {
  Serial.println("Tarjeta encontrada, pero está INACTIVA.");
  enviarLog(uid, nombre, "ACCESO_INACTIVO");
  }
 } else {
     // Si es "pending" o no existe (longitud 0), se niega el acceso.
     if (permiso == "pending") {
           Serial.println("Tarjeta PENDIENTE de registro/activación. Acceso Denegado.");
           enviarLog(uid, nombre, "ACCESO_DENEGADO_PENDIENTE");
     } else {
           Serial.println("Tarjeta NO registrada en la base de datos.");
           enviarLog(uid, "NUEVO_UID", "ACCESO_DENEGADO");
     }
 }
 } else {
 Serial.print("Error de lectura de Firebase: ");
 Serial.println(fbdo.errorReason());
 enviarLog(uid, "ERROR_FIREBASE", "ACCESO_DENEGADO");
 }
}

// Detiene la lectura (standard procedure)
rfid.PICC_HaltA();
rfid.PCD_StopCrypto1();

}

// -----------------------------------------------------
// --- 6. DEFINICIONES DE FUNCIONES DE APOYO ---
// -----------------------------------------------------

String uidToHex(MFRC522::Uid uid) {
String uidString = "";
for (byte i = 0; i < uid.size; i++) {
 if (uid.uidByte[i] < 0x10) {
 uidString += "0";
 }
 uidString += String(uid.uidByte[i], HEX);
}

uidString.toUpperCase();
return uidString; 
}

void enviarLog(String uid, String usuario, String resultado) {
FirebaseJson json;
json.add("uid", uid);
json.add("usuario", usuario);
json.add("resultado", resultado);
json.add("puerta", "Principal");

time_t now = time(nullptr);
json.add("timestamp", (long long)now * 1000); 

if (Firebase.pushJSON(fbdo, "/logs", json)) {
 // Éxito
} else {
 Serial.print("-> ERROR al enviar Log: ");
 Serial.println(fbdo.errorReason());
}
}

// Función central para la apertura (NO BLOQUEANTE)
void startUnlock(String motivo, String uid, String usuario) {
// Evitar abrir si ya está en proceso de apertura/cierre
if (isDoorOpen) {
 Serial.println("Advertencia: Se recibió comando de apertura, pero la puerta ya está abierta.");
 return;
}

Serial.printf(">>> ACCESO PERMITIDO (%s): ACTIVANDO SERVOMOTOR... <<<\n", motivo.c_str());

// 1. Registrar el Log de ACCESO/APERTURA (Solo 1 log)
enviarLog(uid, usuario, motivo);

// --- 2. ABRIR LA PUERTA Y COMENZAR EL TIMER ---
myservo.write(150); // Mueve el servo para abrir
// CRÍTICO: Actualizar estado de Firebase
Firebase.setString(fbdo, "/dispositivos/lector_principal/estado_puerta", "ABIERTA");

// 3. Establecer banderas y el tiempo de inicio
unlockStartTime = millis(); // Captura el tiempo actual
isDoorOpen = true; // Marca que la puerta está abierta

Serial.println(">>> Puerta ABIERTA. Esperando temporizador... <<<");
}