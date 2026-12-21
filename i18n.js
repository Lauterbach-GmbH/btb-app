/* Sprache der Oberfläche: Deutsch / Polnisch.
   Das PDF fürs Büro bleibt immer deutsch; was der Monteur schreibt, bleibt wie geschrieben. */
(function(){
const PL={
'Bau-Tagesbericht':'Raport dzienny budowy','Menü':'Menu','Baustelle':'Budowa','Baustelle auswählen …':'Wybierz budowę …','Datum':'Data',
'Mitarbeiter':'Pracownicy','+ Mitarbeiter':'+ Pracownik','Sonderarbeiten / Extrastunden':'Prace dodatkowe / nadgodziny',
'Gibt es heute Sonderarbeiten auf Extrastunden?':'Czy były dziś prace dodatkowe (dodatkowe godziny)?','Nein':'Nie','Ja':'Tak',
'Der Bericht geht als ':'Raport zostanie wysłany do biura jako ','Sonderarbeit':'praca dodatkowa',' gekennzeichnet ins Büro.':'.',
'Was, wer hat angeordnet, wie viele Stunden?':'Co, kto zlecił, ile godzin?','🎤 Diktieren':'🎤 Dyktuj','Diktieren':'Dyktuj',
'z. B. 2 Std. Kernbohrungen nachträglich, angeordnet von Bauleiter GU Herr …':'np. 2 godz. dodatkowe wiercenia, zlecił kierownik budowy pan …',
'Material':'Materiał','+ Zeile':'+ Wiersz','🎤 Material diktieren':'🎤 Dyktuj materiał',
'Beim Diktieren wird jede Ansage eine Zeile, z. B. „12 Meter Wickelfalzrohr DN 250“.':'Każde zdanie to jeden wiersz, np. „12 metrów rura spiro DN 250”.',
'Fragen an Projektleiter / Klärungspunkte / Behinderungen':'Pytania do kierownika / sprawy do wyjaśnienia / utrudnienia',
'Was fehlt, was ist unklar, wer behindert uns?':'Czego brakuje, co jest niejasne, kto nam przeszkadza?',
'Fotos':'Zdjęcia','📷 Foto machen':'📷 Zrób zdjęcie','Aus Galerie':'Z galerii','Beschreibung (optional)':'Opis (opcjonalnie)',
'Unterschriften':'Podpisy','Bauleiter / Obermonteur':'Kierownik / brygadzista','Name':'Imię i nazwisko','Hier unterschreiben':'Podpisz tutaj',
'Löschen':'Usuń','Kunde (optional)':'Klient (opcjonalnie)','Name Bauleitung Kunde':'Nazwisko kierownika klienta','Unterschrift Kunde':'Podpis klienta',
'Nicht vergessen: Nachweise sind täglich zu schreiben!':'Nie zapomnij: raport trzeba pisać codziennie!',
'Vorschau':'Podgląd','Fertig & senden':'Gotowe i wyślij','Neuen Bericht anfangen':'Nowy raport',
'Neuer Bericht – Kopie von heute (Team & Baustelle)':'Nowy raport – kopia z dziś (ekipa i budowa)','Gesendete Berichte':'Wysłane raporty',
'Einstellungen':'Ustawienia','Schließen':'Zamknij','Abbrechen':'Anuluj','Speichern':'Zapisz',
'Büro-Adresse (nur falls automatisches Senden nicht eingerichtet ist)':'Adres e-mail biura (tylko gdy automatyczne wysyłanie nie działa)',
'Zusätzliche Baustellen (eine pro Zeile, z. B. „2601 Musterbaustelle Musterstadt“)':'Dodatkowe budowy (jedna w wierszu, np. „2601 Musterbaustelle Musterstadt”)',
'Suchen: Nummer, Ort, Kunde …':'Szukaj: numer, miejscowość, klient …','Nicht in der Liste? Baustelle eintippen:':'Nie ma na liście? Wpisz budowę:',
'z. B. Kundendienst Musterstadt':'np. serwis Musterstadt','Übernehmen':'Zatwierdź','Sprechen …':'Mów …','Fertig':'Gotowe',
'Die letzten 30 Berichte bleiben auf diesem Gerät gespeichert.':'Ostatnie 30 raportów zostaje zapisanych na tym urządzeniu.',
'Bericht ist fertig':'Raport gotowy','Teilen (WhatsApp, Mail …)':'Udostępnij (WhatsApp, e-mail …)','PDF speichern':'Zapisz PDF',
'Mail ans Büro vorbereiten':'Przygotuj e-mail do biura','Gesendet – neuen Bericht anfangen':'Wysłano – nowy raport','Zurück zum Bericht':'Wróć do raportu',
'Entfernen':'Usuń','Foto löschen':'Usuń zdjęcie','Std.':'godz.','Menge':'Ilość','Zuletzt':'Ostatnio','Alle Baustellen':'Wszystkie budowy',
'Entwurf wird automatisch gespeichert':'Szkic zapisuje się automatycznie','Entwurf':'Szkic',
// Meldungen
'Bitte noch ausfüllen:':'Proszę jeszcze uzupełnić:','mindestens ein Mitarbeiter mit Stunden':'co najmniej jeden pracownik z godzinami',
'Beschreibung der Sonderarbeiten':'opis prac dodatkowych','Name Bauleiter/Obermonteur':'imię i nazwisko kierownika/brygadzisty',
'Unterschrift Bauleiter/Obermonteur':'podpis kierownika/brygadzisty','Foto wirklich löschen?':'Na pewno usunąć zdjęcie?',
'Ein Bild konnte nicht gelesen werden.':'Nie udało się wczytać zdjęcia.','Keine Baustelle gefunden. Unten eintippen.':'Nie znaleziono budowy. Wpisz poniżej.',
'Wird gesendet …':'Wysyłanie …','Bericht senden':'Wyślij raport','Bericht erneut senden':'Wyślij raport ponownie','Bericht gesendet':'Raport wysłany',
'Im Büro angekommen ✓':'Dotarło do biura ✓','Im Büro angekommen ✓ – als Sonderarbeit gemeldet.':'Dotarło do biura ✓ – zgłoszone jako praca dodatkowa.',
'Bericht gespeichert':'Raport zapisany','Gerade kein Netz. Der Bericht ist gespeichert und geht automatisch raus, sobald wieder Netz da ist.':'Brak zasięgu. Raport jest zapisany i wyśle się automatycznie, gdy będzie zasięg.',
'Neuen Bericht anfangen?':'Nowy raport?','Neuen, leeren Bericht anfangen? Der aktuelle Entwurf wird verworfen.':'Zacząć nowy, pusty raport? Obecny szkic zostanie usunięty.',
'Neu anfangen':'Zacznij od nowa','Neuen Bericht mit gleicher Baustelle und gleichem Team anfangen (Datum heute, ohne Fotos und Unterschriften)?':'Nowy raport z tą samą budową i ekipą (data dzisiejsza, bez zdjęć i podpisów)?',
'Datum ändern':'Zmień datę','So senden':'Wyślij tak','Erneut senden':'Wyślij ponownie','Als Vorlage':'Jako wzór','Noch nichts gesendet.':'Jeszcze nic nie wysłano.',
'Bitte das Mikrofon für diese App erlauben.':'Proszę zezwolić aplikacji na użycie mikrofonu.','Diktieren konnte nicht starten.':'Nie udało się uruchomić dyktowania.',
'Diktieren geht in diesem Browser nicht.\n\nTipp: Auf der Tastatur ist ein Mikrofon-Symbol – damit kann man in jedes Feld sprechen.':'Dyktowanie nie działa w tej przeglądarce.\n\nWskazówka: na klawiaturze jest ikona mikrofonu – można nią dyktować do każdego pola.',
'Teilen hat nicht geklappt. Bitte „PDF speichern“ nehmen.':'Udostępnianie nie zadziałało. Proszę użyć „Zapisz PDF”.',
'✓ Automatisches Senden ans Büro ist eingerichtet.':'✓ Automatyczne wysyłanie do biura jest ustawione.',
'Automatisches Senden ist noch nicht eingerichtet (Einrichtungs-Link vom Büro öffnen).':'Automatyczne wysyłanie nie jest jeszcze ustawione (otwórz link z biura).',
'Ja':'Tak','OK':'OK',
'Mein Plan':'Mój plan','Nächste Tage':'Następne dni','App auf den Startbildschirm legen':'Dodaj aplikację do ekranu głównego','Jetzt hinzufügen':'Dodaj teraz','Später':'Później',
'Dann öffnet sie sich wie jede andere App mit einem Tipp aufs Symbol.':'Wtedy otwiera się jak każda inna aplikacja jednym dotknięciem ikony.',
'Unten auf das Teilen-Symbol (Viereck mit Pfeil nach oben) tippen, dann „Zum Home-Bildschirm“.':'Dotknij na dole ikonę udostępniania (kwadrat ze strzałką w górę), potem „Do ekranu początkowego”.',
'Oben rechts auf ⋮ tippen, dann „Zum Startbildschirm hinzufügen“ oder „App installieren“.':'Dotknij ⋮ w prawym górnym rogu, potem „Dodaj do ekranu głównego” lub „Zainstaluj aplikację”.','Plan konnte nicht abgerufen werden ({0}).':'Nie udało się pobrać planu ({0}).','Letzter Stand: {0}':'Ostatni stan: {0}','Ich bin (dann steht der Plan vom Büro schon drin)':'Jestem (wtedy plan z biura jest już wpisany)',
'– bitte wählen –':'– proszę wybrać –','Karte':'Mapa','Wartung':'Serwis okresowy','Service':'Serwis','frei':'wolne',
'Urlaub':'Urlop','Krank':'Chorobowe','Berufsschule':'Szkoła zawodowa','Überstundenabbau':'Odbiór nadgodzin','Sonstiges':'Inne',
'So':'Nd','Mo':'Pn','Di':'Wt','Mi':'Śr','Do':'Cz','Fr':'Pt','Sa':'Sb',
'Für {0} ist nichts geplant – bitte Baustelle selbst wählen.':'Na {0} nic nie zaplanowano – proszę samemu wybrać budowę.',
// mit Platzhaltern
'Das Datum ist der {0}, nicht heute. Trotzdem so senden?':'Data to {0}, a nie dzisiaj. Wysłać mimo to?',
'{0} Bericht wartet auf Netz – geht automatisch raus':'{0} raport czeka na zasięg – wyśle się automatycznie',
'{0} Berichte warten auf Netz – geht automatisch raus':'Raporty czekające na zasięg: {0} – wyślą się automatycznie',
'Automatisches Senden ist auf diesem Gerät noch nicht eingerichtet. Bitte {0} und in die WhatsApp-Projektgruppe oder per Mail an {1} schicken.':'Automatyczne wysyłanie nie jest ustawione na tym urządzeniu. Proszę {0} i wysłać do grupy WhatsApp budowy lub e-mailem na {1}.',
'„Teilen“':'„Udostępnij”','„PDF speichern“':'„Zapisz PDF”','{0} Pos.':'{0} poz.','{0} Foto':'{0} zdjęcie','{0} Fotos':'Zdjęcia: {0}','Name {0}':'Pracownik {0}'
};
let lang=(()=>{try{return localStorage.getItem('btb-lang')||(/^pl/i.test(navigator.language)?'pl':'de')}catch(e){return 'de'}})();
window.btbLang=()=>lang;
window.T=(s,...a)=>{let t=lang==='pl'&&PL[s]!=null?PL[s]:s;a.forEach((v,i)=>t=t.split(`{${i}}`).join(v));return t;};
const orig=new WeakMap();
function walk(root){
  const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
  while(n=tw.nextNode()){if(n.parentElement.closest('script,style,#projektTxt,#draftInfo,#planHeute,#planWoche,#planWer,#sWer,#outboxInfo,#sendFile,#micLive,#pListe,#verlaufListe,#msgText,datalist'))continue;
    if(!orig.has(n))orig.set(n,n.nodeValue);const o=orig.get(n),k=o.trim();if(!k)continue;
    const t=lang==='pl'&&PL[k]!=null?PL[k]:k;n.nodeValue=o.replace(k,t);}
  root.querySelectorAll('[placeholder],[aria-label]').forEach(el=>{
    if(el.closest('#maListe,#matListe,#fotoListe'))return;
    ['placeholder','aria-label'].forEach(a=>{if(!el.hasAttribute(a))return;const key='data-o-'+a;if(!el.hasAttribute(key))el.setAttribute(key,el.getAttribute(a));
      const o=el.getAttribute(key);el.setAttribute(a,lang==='pl'&&PL[o]!=null?PL[o]:o);});
  });
}
window.btbApplyLang=()=>{document.documentElement.lang=lang;walk(document.body);const b=document.getElementById('btnLang');if(b)b.textContent=lang==='pl'?'DE':'PL';document.title=T('Bau-Tagesbericht');};
window.btbSetLang=l=>{lang=l;try{localStorage.setItem('btb-lang',l)}catch(e){}btbApplyLang();window.dispatchEvent(new Event('btb-lang'));};
})();
