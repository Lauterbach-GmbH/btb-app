# Betrieb über Microsoft 365 (Power Automate Premium)

Damit laufen BTB-App und Plantafel ohne den Claude-PC als Server:

```
Handy (BTB-App) ──POST Bericht──▶ Flow „BTB-App“ ──▶ SharePoint: Planung/BTB-Eingang/*.pdf + *.json
Handy (BTB-App) ──GET Plan──────▶ Flow „BTB-App“ ◀── SharePoint: Planung/monteure.json, projekte.json
Büro (Plantafel) ◀──Microsoft-Anmeldung, Graph──▶ SharePoint: Planung/plan.json (+ schreibt monteure.json)
Claude-PC (nur noch Hintergrund): Berichte einsortieren, projekte.json pflegen, Wartungen aus PDS, Entwürfe Bauablaufpläne
```

Fällt der Claude-PC aus, können die Monteure trotzdem senden und ihren Plan abrufen. Das Büro plant trotzdem weiter.

Zeitbedarf: etwa 1 Stunde. Reihenfolge einhalten.

---

## 1. Lizenz buchen

1. Microsoft 365 Admin Center → **Marketplace** → „Power Automate Premium“ → 1 Lizenz kaufen
   (Listenpreis ca. 15 € je Nutzer und Monat – Preis dort prüfen). Eine Testversion geht auch; vor ihrem Ende die bezahlte Lizenz demselben Konto zuweisen.
2. Die Lizenz dem Konto zuweisen, dem der Flow gehören soll.
   Empfehlung: ein Konto, das bleibt (nicht das eines Mitarbeiters, der gehen könnte).
   Später eine zweite Person als **Mitbesitzer** des Flows eintragen.

Nur der Besitzer des Flows braucht die Lizenz. Die Monteure brauchen keine.

## 2. Ordner in SharePoint

In der Dokumentbibliothek fürs Büro einen Ordner für die Planung anlegen (hier `Planung` genannt; ein nummerierter Name wie `10.6 Planung` geht genauso – dann überall diesen Namen nehmen), darin den Unterordner **`BTB-Eingang`**.

- In `Planung` die Datei **`projekte.json`** ablegen. Sie enthält die Baustellenliste für die App, im gleichen Format wie `empfang/projekte.beispiel.json`.
  Diese Datei pflegt später der Claude-PC.
- `plan.json` und `monteure.json` legt die Plantafel selbst an (`monteure.json` schon beim ersten Öffnen nach der Anmeldung).
  Bis dahin meldet der Flow beim Abruf des Plans einen Fehler – die App zeigt dann einfach keinen Plan, das ist harmlos.
- Die Versionierung der Bibliothek eingeschaltet lassen. Sie ersetzt die tägliche Sicherung.

## 3. Flow „BTB-App“ bauen

Power Automate → **Erstellen** → **Sofortiger Cloud-Flow** → Name `BTB-App` → Auslöser
**„Wenn eine HTTP-Anforderung empfangen wird“**.

### Auslöser
- **Wer kann den Flow auslösen?** → **Jeder**. Das Geheimnis steckt in der langen Adresse, die erst nach dem Speichern erscheint.
- Methode: **leer lassen**. Dann nimmt der Flow GET (Plan abholen) und POST (Bericht senden) an.
- JSON-Schema: leer lassen.

### Aktion: Bedingung „Ist es ein Bericht?“
- links (Ausdruck): `empty(triggerOutputs()?['queries']?['aktion'])`
- **ist gleich**
- rechts (Ausdruck): `true`

### Zweig **Wahr** (Bericht ablegen)

1. **Verfassen** (umbenennen in `Bericht`). Eingabe als Ausdruck:
   `json(string(triggerBody()))`
2. **Verfassen** (umbenennen in `Dateiname`). Eingabe als Ausdruck:
   `concat(replace(coalesce(outputs('Bericht')?['dateiname'],'BTB.pdf'),'.pdf',''),'__',outputs('Bericht')?['id'],'.pdf')`
3. **SharePoint → Datei erstellen**
   - Websiteadresse: die Büro-Seite; Ordnerpfad: `…/Planung/BTB-Eingang` (über das Ordnersymbol wählen)
   - Dateiname: `outputs('Dateiname')`
   - Dateiinhalt (Ausdruck): `base64ToBinary(outputs('Bericht')?['pdf'])`
4. **SharePoint → Datei erstellen** (zweite, für die Angaben zum Bericht)
   - gleicher Ordner
   - Dateiname (Ausdruck): `replace(outputs('Dateiname'),'.pdf','.json')`
   - Dateiinhalt (Ausdruck):
     `string(setProperty(setProperty(removeProperty(outputs('Bericht'),'pdf'),'datei',outputs('Dateiname')),'empfangen',utcNow()))`
5. *(optional, nur mit OK von Heiko)* **Bedingung** `outputs('Bericht')?['sonderarbeiten']` ist gleich `true`
   → **Outlook: E-Mail senden (V2)** ans Büro, Betreff (Ausdruck) `concat('SONDERARBEITEN: ',outputs('Bericht')?['betreff'])`,
   die PDF als Anlage (Name `outputs('Dateiname')`, Inhalt `base64ToBinary(outputs('Bericht')?['pdf'])`).
6. **Antwort**
   - Statuscode `200`
   - Header: `Access-Control-Allow-Origin` = `*` und `Content-Type` = `application/json`
   - Text: `{"ok":true}`

### Zweig **Falsch** (Plan oder Baustellenliste ausliefern)

1. **SharePoint → Dateiinhalt über Pfad abrufen**
   - Websiteadresse: die Büro-Seite
   - Dateipfad (Ausdruck), Bibliothek und Ordner so, wie sie im Ordnersymbol angezeigt werden, z. B.:
     `concat('/Freigegebene Dokumente/Planung/', if(equals(triggerOutputs()?['queries']?['aktion'],'projekte'),'projekte.json','monteure.json'))`
2. **Antwort**
   - Statuscode `200`
   - Header: `Access-Control-Allow-Origin` = `*` und `Content-Type` = `application/json`
   - Text: dynamischer Inhalt **Dateiinhalt** aus Schritt 1

**Speichern.** Danach steht im Auslöser die **HTTP-URL**. Kopieren und wie ein Passwort behandeln.

> **Doppelte Berichte:** Wird ein Bericht zweimal gesendet (z. B. Antwort ging im Funkloch verloren), hat er dieselbe Kennung im Dateinamen.
> Beim Test einmal denselben Bericht zweimal senden (Abschnitt 6) und im Ausführungsverlauf nachsehen:
> - **Läuft der zweite Durchlauf erfolgreich** (Datei wird überschrieben) → nichts zu tun.
> - **Schlägt „Datei erstellen“ fehl, weil die Datei schon da ist** → eine zweite Aktion **Antwort** neben die erste setzen
>   (Statuscode `200`, gleiche Header, Text `{"ok":true,"doppelt":true}`) und bei ihr unter **Einstellungen → Ausführen nach**
>   nur „bei Fehler“ von der PDF-Aktion „Datei erstellen“ anhaken. Sonst schickt die App denselben Bericht immer wieder.

## 4. Anmeldung für die Plantafel (Entra-App-Registrierung, kostenlos)

Entra Admin Center → **Identität → Anwendungen → App-Registrierungen → Neue Registrierung**

- Name: `Baustellenplanung`
- Kontotypen: **Nur Konten in diesem Organisationsverzeichnis**
- Umleitungs-URI: Plattform **Single-Page-Anwendung (SPA)**,
  `https://lauterbach-gmbh.github.io/btb-app/buero/`
  (unter *Authentifizierung* zusätzlich `https://lauterbach-gmbh.github.io/btb-app/buero/index.html` eintragen)
- Danach **API-Berechtigungen → Berechtigung hinzufügen → Microsoft Graph → Delegierte Berechtigungen → `Files.ReadWrite.All`**
  → **Administratorzustimmung für … erteilen**
- Unter **Übersicht** die **Anwendungs-ID (Client)** und die **Verzeichnis-ID (Mandant)** notieren.

Die Plantafel kann damit nur, was der angemeldete Mitarbeiter in SharePoint ohnehin darf.
Wer keinen Zugriff auf den Ordner `Planung` hat, kann auch nicht planen.

## 5. Links erzeugen

Die Seite `https://lauterbach-gmbh.github.io/btb-app/buero/einrichten.html` öffnen und eintragen:
- Mandanten-ID, Client-ID
- SharePoint-Seite in der Form `<firma>.sharepoint.com:/sites/<Seite>`
- Bibliothek: leer lassen, wenn es die Standardbibliothek ist
- Ordner: so wie in Abschnitt 2 angelegt (z. B. `Planung` oder `10.6 Planung`)
- Flow-Adresse

Die Seite rechnet nur im Browser und speichert nichts. Sie erzeugt zwei Links:
- **Plantafel-Link:** auf jedem Büro-Rechner einmal öffnen. Danach reicht die normale Adresse `…/buero/`.
- **Monteur-Link:** an die Handys der Monteure (wie bisher der Einrichtungs-Link).

Im Code und im öffentlichen Repo stehen keine Firmendaten. Alles steckt nur in diesen Links.

**Einfacher für die Handys:** In der Plantafel unter **Trupps** auf „📱 einrichten“ klicken und beim ersten Mal die Flow-Adresse
einmal einfügen (sie wird als `app-adresse.txt` im Planungsordner gespeichert). Dann zeigt die Plantafel unter **Trupps** bei jedem eigenen Monteur den Knopf
**„📱 einrichten“** mit einem QR-Code. Der Monteur scannt ihn mit der Handy-Kamera – die App ist eingerichtet und „Ich bin“ schon gewählt.
Für Monteure außer Haus gibt es daneben „Per WhatsApp senden“. Die Datei liegt nur im SharePoint, nicht im Repo.

## 6. Test

1. Plantafel-Link öffnen → mit dem Firmenkonto anmelden. Oben rechts muss „SharePoint · Name“ stehen.
2. Unter **Trupps** die echten Monteure/Kolonnen eintragen. Danach liegen `plan.json` und `monteure.json` im Ordner `Planung`.
3. Auf einem Handy den Monteur-Link öffnen → Einstellungen → „Ich bin …“. Die Namen aus der Plantafel müssen erscheinen.
4. Einen Einsatz für heute planen. Das Handy zeigt ihn unter „Mein Plan“ (App neu öffnen).
5. Einen Test-Bericht senden. PDF und JSON müssen in `Planung/BTB-Eingang` liegen. In Power Automate den Ausführungsverlauf ansehen.
6. Den gleichen Plan auf zwei Rechnern öffnen und auf beiden etwas ändern. Der zweite Rechner muss melden: „Jemand anderes hat den Plan gerade geändert“.

## 6a. Wartungen aus PDS

Alle zwei Monate (1. Feb/Apr/Jun/Aug/Okt/Dez, 7:30) schickt der Claude-PC Heiko die Erinnerung
„Wartungen aus PDS auslesen“. Heiko öffnet am Claude-PC eine Sitzung (Ordner `C:\Claude`) und schreibt
**„Wartungen aus PDS jetzt auslesen“** (Ablauf: `C:\Claude\Ablaeufe\wartungen-pds.md`). Der Claude-PC liest PDS
(nur lesen) und überschreibt `wartungen-pds.json` im Planungsordner. Ganz automatisch geht es nicht: geplante
Aufgaben haben keine Bildschirmsteuerung. Das Schreibrecht gilt nur für diese eine Datei und nur in Sitzungen am PC.

```json
{"stand":"2026-12-22T12:35:00+01:00","quelle":"PDS","wartungen":[
  {"pds":"W001","kunde":"…","objekt":"Anlage","ort":"Ort","adresse":"Straße, PLZ Ort",
   "faellig":"2027-03","intervall":12,"letzte":null,"bemerkung":"Leistung; Hinweise","status":"unklar"}]}
```

- `pds`: Die PDS-Liste hat keine feste Nummer; „W001…“ ist nur eine laufende Nummer. Die Plantafel erkennt eine
  Wartung deshalb an **Kunde + Objekt + Ort + Leistung** (Bemerkung bis zum ersten „;“). Diese Texte genau aus PDS übernehmen,
  eigene Hinweise nur hinter „;“. Gleiche Zeilen am selben Objekt werden nach Fälligkeit durchgezählt.
- `status` (optional, nur für neue Wartungen): z. B. `unklar` für Fälligkeit vor dem 1.1. des Vorjahres
  oder Kunden, die in PDS als „NICHT verwenden!“ markiert sind.

Beim nächsten Öffnen gleicht die Plantafel ab: neue Wartungen kommen dazu, Kunde/Anlage/Ort/Intervall werden aktualisiert,
die Fälligkeit nur nach vorne. Status und Bemerkung aus der Plantafel bleiben. Gelöscht wird nichts; was in PDS fehlt,
bekommt den Hinweis „nicht mehr in PDS“. Abgeglichen wird jede Datei nur einmal (`stand` muss neuer sein).
Erster Stand: 22.12.2026, 142 Wartungen (alle jährlich), 13 davon „unklar“.

## 7. Was der Claude-PC dann noch tut (Auftrag per Mail)

- `Planung/BTB-Eingang` ist per OneDrive synchronisiert. Neue Berichte in die Projektordner einsortieren, wie bisher.
  Die PDF steht im Feld `datei` der JSON-Datei.
- Wartungen aus PDS liefern (`wartungen-pds.json`, siehe 6a).

## 7a. Geplante Cloud-Aufgabe „Plantafel – Mails, Teams und Berichte nachtragen“ (seit 24.12.2026)

Läuft werktags morgens und mittags in der Cloud (claude.ai, Connector Microsoft 365), der PC muss nicht an sein.

- Service-Fälle aus Kundenmails → `plan.json` › Service (Notfall = Prio 1), dazu ein Antwort-Entwurf in Outlook (wird nicht gesendet).
- Terminpläne aus Mails und Projekt-Teams → Bauablaufplan als **Entwurf** in `plan.json` › Projekte.
  Bestätigte Phasen (ohne Entwurf-Haken) werden nie geändert.
- Neue Baustellen → `projekte.json`.
- Bautagesberichte aus `BTB-Eingang` nur auswerten (Soll/Ist), nichts eintragen.
- Merkdatei `ueberwachung-stand.json` im Planungsordner. Tagesbericht mittags per Mail, Notfälle sofort.
- Verwalten (Zeiten, Connector, Läufe ansehen): claude.ai › Code › Routinen.

Hinweis Plantafel: Ein neuer Browser zeigt nur Musterdaten, bis er einmal mit dem Einrichtungslink (`…/buero/#m365=…`, Abschnitt 5) geöffnet wurde.

Der Weg über den Claude-PC (`empfang/server.js`) funktioniert weiter. Er versteht dieselben Anfragen.
Man kann also jederzeit zurück- oder umschalten, nur der Monteur-Link ändert sich.
