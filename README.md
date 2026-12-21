# BTB-App – Bau-Tagesbericht Lauterbach GmbH

Web-App für Handy und Tablet: Monteure erfassen den Bau-Tagesbericht (Baustelle, Mitarbeiter/Stunden,
Sonderarbeiten, Material, Klärungspunkte, Fotos, Unterschriften), die App macht daraus ein PDF im Layout
des Papier-Vordrucks und schickt es automatisch ins Büro. Deutsch, Polnisch und Slowakisch, funktioniert auch ohne Netz.

- **App:** liegt im Hauptordner, wird über GitHub Pages ausgeliefert (`https://lauterbach-gmbh.github.io/btb-app/`).
- **Empfang:** Ordner `empfang/`, läuft auf dem Claude-PC (siehe unten).
- In diesem Archiv stehen **keine** internen Daten: keine Projektliste, keine Adresse des Empfangs, kein Schlüssel.

## Wie ein Bericht ins Büro kommt

**Zwei Betriebsarten, gleiche App:**
- **Microsoft 365 (empfohlen):** Ein Power-Automate-Flow nimmt die Berichte an und liefert die Pläne aus. Die Plantafel speichert in SharePoint, Anmeldung mit dem Firmenkonto. Einrichtung: **[ANLEITUNG-MICROSOFT365.md](ANLEITUNG-MICROSOFT365.md)**, Links über `buero/einrichten.html`.
- **Claude-PC:** `empfang/server.js` mit Tailscale Funnel (unten beschrieben).

Beide verstehen dieselben Anfragen: `POST` Bericht (als `text/plain`), `GET ?aktion=projekte`, `GET ?aktion=monteure`.

1. Monteur tippt „Fertig & senden“. Die App schickt PDF + Eckdaten an den Empfang auf dem Claude-PC.
   Ohne Netz bleibt der Bericht auf dem Handy und geht automatisch raus, sobald wieder Netz da ist.
2. Der Empfang legt `…pdf` und `…__<id>.json` (Eckdaten) in den Ordner **BTB-Eingang** (10. Büro, per OneDrive synchronisiert).
3. Der Claude-PC kopiert jeden Bericht anhand der Projektnummer nach
   `<Projekt-Team> › Allgemein › 05_Baustelle › 05.1 Bautagesberichte`.
   Berichte mit `_SONDERARBEITEN` im Namen meldet er zusätzlich per Mail an Heiko.

## Monteur einrichten

Das Büro schickt jedem Monteur einmal den **Einrichtungs-Link** (per WhatsApp):
`https://lauterbach-gmbh.github.io/btb-app/#setup=<Empfangs-Adresse mit Schlüssel, base64>`
Öffnen → im Browser-Menü „Zum Startbildschirm hinzufügen“. Fertig.

## Empfang auf dem Claude-PC einrichten

Voraussetzung: Node.js (ist für den WhatsApp-Bot schon da), pm2, Tailscale.

1. Archiv holen: `git clone https://github.com/Lauterbach-GmbH/btb-app.git C:\Claude\btb-app`
2. `C:\Claude\btb-app\empfang\config.beispiel.json` nach `config.json` kopieren und eintragen:
   - `key`: langer Zufallsschlüssel (z. B. `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`)
   - `eingang`: lokaler Pfad des synchronisierten Ordners BTB-Eingang
3. `projekte.json` anlegen (Liste der aktiven Projekte aus der WIKI-Liste „Projekte“, Format `[{"nr":"2601","name":"Musterbaustelle Musterstadt"}, …]`)
   und bei neuen Projekten aktuell halten.
4. Start: `pm2 start C:\Claude\btb-app\empfang\server.js --name btb-empfang` und `pm2 save`
   Test: `http://127.0.0.1:8787/gesund` → `{"ok":true}`
5. Erreichbar machen (der Empfang hört nur auf 127.0.0.1): Tailscale installieren, mit dem Firmenkonto anmelden,
   dann `tailscale funnel --bg 8787`. Adresse: `https://<rechnername>.<tailnet>.ts.net/btb?key=<Schlüssel>`
6. Einrichtungs-Link bauen: Adresse aus 5. base64-kodieren und hinter `#setup=` hängen.

Sicherheit: nur `/btb` mit richtigem Schlüssel, nur PDFs, höchstens 40 MB, 30 Anfragen pro Minute, gleiche Berichte
werden nicht doppelt abgelegt, alles wird in `empfang.log` protokolliert. Schlüssel wechseln = neuer Einrichtungs-Link für alle.

## Updates

Änderungen an der App: ins Archiv hochladen, GitHub Pages veröffentlicht automatisch. Die Handys holen sich die
neue Fassung beim nächsten Öffnen mit Netz.

## Baustellenplanung (Plantafel fürs Büro)

Ordner `buero/`. Drei Ebenen:

1. **Bauablaufplan je Projekt**: Phasen mit Zeitraum, Gewerk, Stärke und festem Trupp, dazu feste Termine aus dem GU-Plan. Claude erstellt den Entwurf aus GU-Bauzeitenplan und Kalkulation, das Büro prüft ihn („Entwurf“ → „Alles geprüft“).
2. **Wochenplan**: Monteure und Kolonnen × Tage. „Vorschlag aus Bauablaufplänen“ trägt die festen Trupps in freie Tage ein, alles andere wird von Hand ergänzt (ziehen oder klicken). Hinweise: doppelt verplant, Feiertag (RLP), Bedarf laut Plan nicht gedeckt.
3. **Wartung und Service**: Fällige Wartungen und offene Service-Einsätze stehen rechts unter „Noch einzuplanen“. Service nimmt jeder im Büro direkt auf (Telefon).

Die Monteur-App zeigt unter „Mein Plan“ den Tag und die nächsten zwei Wochen und belegt die Baustelle im Bericht vor („Ich bin …“ in den Einstellungen).

**Betrieb:** Der BTB-Empfang liefert die Plantafel unter `/buero/` aus (Passwort `bueroPasswort` in `config.json`). Die Daten liegen in `plan` (JSON, OneDrive-synchronisiert), täglich eine Sicherung im Ordner `Sicherung`. Ohne Server zeigt `buero/index.html` Musterdaten zur Vorführung.
