// ===========================================================================
// Ultrakompakter WebRTC-Signaling-Server für "SuperSmash: Cyber Duel"
// ---------------------------------------------------------------------------
// Aufgabe: Zwei Spieler über einen zufälligen 4-stelligen Raum-Code zusammen-
// bringen und danach ihre WebRTC-Handshake-Daten (SDP Offer/Answer + ICE
// Candidates) eins zu eins weiterleiten. Am Gameplay ist dieser Server NICHT
// beteiligt — das läuft nach dem Handshake komplett Peer-to-Peer.
//
// Setup:   npm install ws
// Start:   node signaling_server.js                (lauscht auf Port 8080)
//          PORT=1234 node signaling_server.js      (eigener Port)
// Render:  Start-Command "node signaling_server.js" — Render setzt die
//          PORT-Umgebungsvariable automatisch. Im Spiel dann einfach die URL
//          in scripts/network_manager.gd von "ws://localhost:8080" auf
//          "wss://<deine-app>.onrender.com" umstellen.
// ===========================================================================
"use strict";

const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;

// Zeichensatz ohne 0/O und 1/I — die Raum-Codes bleiben eindeutig ablesbar.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// code -> { host: WebSocket, guest: WebSocket | null }
const rooms = new Map();

const wss = new WebSocketServer({ port: PORT });
console.log(`[signaling] Server lauscht auf Port ${PORT}`);

// Fehlerresistent senden: geschlossene/tote Sockets einfach ignorieren.
function send(ws, obj) {
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj));
}

// Zufälligen, noch freien 4-stelligen Raum-Code würfeln.
function makeCode() {
  let code;
  do {
    code = Array.from({ length: 4 }, () =>
      CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
    ).join("");
  } while (rooms.has(code));
  return code;
}

// Der jeweils andere Spieler im selben Raum (oder null).
function partnerOf(ws) {
  const room = rooms.get(ws.roomCode);
  if (!room) return null;
  return ws === room.host ? room.guest : room.host;
}

wss.on("connection", (ws) => {
  ws.roomCode = null;

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return; // kaputtes JSON kommentarlos verwerfen
    }

    switch (msg.type) {
      // --- Raum erstellen: Code generieren und an den Host zurückmelden ---
      case "host": {
        if (ws.roomCode) return; // hängt bereits in einem Raum
        const code = makeCode();
        rooms.set(code, { host: ws, guest: null });
        ws.roomCode = code;
        send(ws, { type: "room_created", code });
        console.log(`[signaling] Raum ${code} erstellt`);
        break;
      }

      // --- Raum beitreten: maximal 2 Spieler pro Raum ---
      case "join": {
        if (ws.roomCode) return;
        const code = String(msg.code || "").trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: "error", message: "Raum nicht gefunden — Code prüfen!" });
          return;
        }
        if (room.guest) {
          send(ws, { type: "error", message: "Raum ist bereits voll." });
          return;
        }
        room.guest = ws;
        ws.roomCode = code;
        // Beide Spieler sind da -> Match! Ab jetzt leitet der Server nur noch
        // die WebRTC-Signaling-Daten weiter und hält sich sonst komplett raus.
        send(room.host, { type: "match_ready", role: "host" });
        send(room.guest, { type: "match_ready", role: "guest" });
        console.log(`[signaling] Raum ${code} voll — WebRTC-Handshake startet`);
        break;
      }

      // --- WebRTC-Signaling (SDP Offer/Answer + ICE) 1:1 zum Partner ---
      case "signal": {
        send(partnerOf(ws), { type: "signal", data: msg.data });
        break;
      }
    }
  });

  ws.on("close", () => {
    const room = rooms.get(ws.roomCode);
    if (!room) return;
    // Partner informieren und den Raum aufräumen.
    send(partnerOf(ws), { type: "peer_left" });
    rooms.delete(ws.roomCode);
    console.log(`[signaling] Raum ${ws.roomCode} geschlossen`);
  });

  // Socket-Fehler münden ohnehin im close-Handler — nur Absturz verhindern.
  ws.on("error", () => {});
});
