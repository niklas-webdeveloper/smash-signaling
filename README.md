# smash-signaling

WebRTC-Signaling-Server für **SuperSmash: Cyber Duel** (Godot-Prototyp).

Der Server hat genau eine Aufgabe: Er bringt zwei Spieler über einen zufälligen
4-stelligen Raum-Code zusammen und leitet danach ihre WebRTC-Handshake-Daten
(SDP Offer/Answer + ICE Candidates) eins zu eins weiter. Das eigentliche
Gameplay läuft anschließend komplett **Peer-to-Peer** — der Server ist ab dann
raus und verursacht praktisch keine Last.

## Lokal starten

```bash
npm install
npm start          # lauscht auf ws://localhost:8080
PORT=1234 npm start  # eigener Port
```

## Auf Render deployen

1. Auf [render.com](https://render.com) → **New → Web Service** → dieses
   GitHub-Repo (`smash-signaling`) verbinden.
2. Einstellungen (Render erkennt Node automatisch):
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free reicht völlig.
3. Render setzt die `PORT`-Umgebungsvariable automatisch — der Server liest
   sie bereits aus, es ist keine weitere Konfiguration nötig.
4. Nach dem Deploy bekommst du eine URL wie `https://smash-signaling.onrender.com`.

## Das Spiel auf den Server umstellen

Im Godot-Projekt in `scripts/network_manager.gd` die Konstante umstellen
(`wss://` statt `https://`!):

```gdscript
const DEFAULT_SIGNALING_URL := "wss://smash-signaling.onrender.com"
```

## Wichtig beim Free-Tier

Render legt kostenlose Services nach ~15 Minuten ohne Traffic schlafen — der
**erste** Verbindungsversuch danach kann 30–60 Sekunden dauern (Cold Start).
Einfach kurz warten und erneut auf „MATCH HOSTEN“ klicken.

## Protokoll (Kurzreferenz)

| Richtung        | Nachricht                                   | Bedeutung                                    |
| --------------- | ------------------------------------------- | -------------------------------------------- |
| Client → Server | `{"type":"host"}`                           | Raum erstellen                               |
| Server → Client | `{"type":"room_created","code":"XZ4R"}`     | Raum-Code für den Host                       |
| Client → Server | `{"type":"join","code":"XZ4R"}`             | Raum beitreten (max. 2 Spieler)              |
| Server → beide  | `{"type":"match_ready","role":"host/guest"}`| Beide da — WebRTC-Handshake startet          |
| beide ↔ beide   | `{"type":"signal","data":{…}}`              | SDP/ICE, wird 1:1 zum Partner weitergeleitet |
| Server → Client | `{"type":"peer_left"}`                      | Der Partner hat die Verbindung getrennt      |
| Server → Client | `{"type":"error","message":"…"}`            | z. B. Raum nicht gefunden / Raum voll        |
