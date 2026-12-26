/* Mail-Regeln für Jarvis: ordnen eine Mail in eine von fünf Gruppen ein.
   Dieselbe Datei nutzen die Seite (Live-Gmail im Browser) und GMX live (tools/gmx-mcp/live.mjs).
   Die Regeln sortieren nur in der Ansicht. Im Postfach wird nie etwas verschoben, gelöscht oder gesendet.

   Gruppen:  heute | antwort | warten | info | rauschen
   „warten“ setzt diese Datei nicht selbst: Das erkennen Seite und Abruf an gesendeten Mails ohne Antwort.
   Fällt eine Mail durch alle festen Regeln, kommt sie mit regel "rest" nach „Antwort nötig“.
   Solche Restfälle ordnet Claude im Briefing-Lauf noch einmal ein (Feld mailKI in data/briefing.json).

   Diese Datei liegt öffentlich auf der Seite: hier keine Namen, Adressen oder andere persönliche Daten eintragen. */
(function (root) {
  var GRUPPEN = [
    { key: 'heute', label: 'Heute', erklaerung: 'Frist, Mahnung oder Termin in den nächsten 2 Tagen. Das zuerst lesen.' },
    { key: 'antwort', label: 'Antwort nötig', erklaerung: 'Eine Person schreibt dir oder bittet um Rückmeldung.' },
    { key: 'warten', label: 'Warten', erklaerung: 'Du hast geschrieben und wartest auf Antwort. Keine Aufgabe, nur zur Erinnerung.' },
    { key: 'info', label: 'Zur Info', erklaerung: 'Automatische Nachrichten ohne Handlung, z. B. Bestellungen, Belege, Konto-Hinweise.' },
    { key: 'rauschen', label: 'Rauschen', erklaerung: 'Werbung, Newsletter und Spam. Nur gezählt, aufklappen zeigt die Absender.' },
  ];
  // Alte Gruppennamen (bis 13.12.2026) auf die neuen abbilden.
  var ALT = { wichtig: 'antwort', unwichtig: 'info', spam: 'rauschen', werbung: 'rauschen' };

  var DRINGEND = ['dringend', 'eilt', 'eilig', 'sofort', 'bis heute', 'bis morgen', 'heute noch', 'noch heute',
    'letzte erinnerung', 'mahnung', 'zahlungserinnerung', 'läuft ab', 'laeuft ab', 'frist endet', 'fristablauf', 'letzte chance zur abgabe'];
  var WICHTIG = ['rechnung', 'zahlung', 'lastschrift', 'frist', 'fällig', 'faellig', 'termin', 'prüfung', 'pruefung',
    'klausur', 'klassenarbeit', 'abgabe', 'technikerarbeit', 'technikerschule', 'schule', 'zeugnis', 'bewerbung',
    'vorstellungsgespräch', 'vertrag', 'kündigung', 'kuendigung', 'einladung', 'behörde', 'finanzamt', 'versicherung',
    'arzt', 'praxis', 'bank', 'sicherheitswarnung', 'passwort', 'konto gesperrt', 'paket', 'zustellung', 'lieferung'];
  // Wörter, bei denen ein nahes Datum auch in automatischen Mails eine Frist ist (nicht z. B. bei Paketen)
  var FRIST = ['rechnung', 'zahlung', 'lastschrift', 'frist', 'fällig', 'faellig', 'termin', 'prüfung', 'pruefung',
    'klausur', 'klassenarbeit', 'abgabe', 'vertrag', 'kündigung', 'kuendigung', 'anmeldung', 'bewerbung'];
  var BITTE = ['rückmeldung', 'rueckmeldung', 'antwort erbeten', 'bitte um antwort', 'bitte bestätigen', 'bitte bestaetigen',
    'bestätigung erforderlich', 'bitte melde', 'meld dich', 'melde dich', 'kannst du', 'könntest du', 'können sie', 'könnten sie',
    'hast du zeit', 'haben sie zeit', 'bitte schick', 'bitte senden'];
  var WERBUNG = ['newsletter', 'angebot', 'rabatt', 'sale', 'gutschein', 'deal', 'aktion', 'gewinnspiel', 'jetzt sparen',
    'nur heute', 'black friday', 'cyber', 'exklusiv', 'neu im shop', 'gratis', '% auf', 'prozent auf'];
  var AUTOMATISCH = /(no-?reply|noreply|do-?not-?reply|notification|benachrichtigung|mailer-daemon|newsletter|marketing|^(info|news|service|support|hello|hallo|team|updates?|alerts?|rechnung|rechnungen|billing|invoice|kundenservice|buchhaltung|bestellung|order|orders|versand|shop|account|konto|security|sicherheit|mail|post|kontakt|status|system)@)/i;
  var WICHTIGE_ORDNER = /techniker|schule|pr(ü|ue)fung|maschinenbau|steuer|finanzen|doktor|arzt|betrieb/i;

  // Treffer nur am Wortanfang, damit z. B. „Datenbank“ nicht als „bank“ zählt.
  function finde(text, woerter) {
    var t = ' ' + String(text || '').toLowerCase();
    for (var k = 0; k < woerter.length; k++) {
      var w = woerter[k], i = t.indexOf(w);
      while (i !== -1) {
        if (!/[a-z0-9äöüß]/.test(t[i - 1])) return w;
        i = t.indexOf(w, i + 1);
      }
    }
    return null;
  }

  // Sucht ein Datum wie 15.12. oder 15.12.2026 in den nächsten 2 Tagen (heute, morgen, übermorgen).
  function baldigesDatum(text, jetzt) {
    var re = /(^|[^\d])(\d{1,2})\.(\d{1,2})\.(\d{2,4})?/g, m;
    var heute = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
    while ((m = re.exec(String(text || '')))) {
      var tag = +m[2], mon = +m[3] - 1, jahr = m[4] ? +m[4] : heute.getFullYear();
      if (jahr < 100) jahr += 2000;
      if (tag < 1 || tag > 31 || mon < 0 || mon > 11) continue;
      var d = new Date(jahr, mon, tag);
      if (!m[4] && d - heute < -200 * 864e5) d = new Date(jahr + 1, mon, tag); // 02.01. im Dezember = nächstes Jahr
      var diff = Math.round((d - heute) / 864e5);
      if (diff >= 0 && diff <= 2) return { text: String(tag).padStart(2, '0') + '.' + String(mon + 1).padStart(2, '0') + '.', tage: diff };
    }
    return null;
  }

  /* mail: { adresse, betreff, text (Auszug), ordner ('Posteingang' | 'Spam' | eigener Ordner),
             liste (Massenmail mit Abmeldelink), kategorien (Gmail: ['promotions','social', …]) }
     Ergebnis: { gruppe, grund, regel } */
  function einordnen(mail, jetzt) {
    jetzt = jetzt || new Date();
    var adr = String(mail.adresse || '').toLowerCase();
    var betreff = String(mail.betreff || ''), text = betreff + ' ' + String(mail.text || '');
    var auto = AUTOMATISCH.test(adr);
    var kat = mail.kategorien || [];
    if (mail.ordner === 'Spam') return { gruppe: 'rauschen', grund: 'Vom Postfach als Spam erkannt', regel: 'spam' };
    if (kat.indexOf('promotions') >= 0) return { gruppe: 'rauschen', grund: 'Gmail-Kategorie Werbung', regel: 'kategorie' };
    if (kat.indexOf('social') >= 0) return { gruppe: 'rauschen', grund: 'Gmail-Kategorie Soziale Netzwerke', regel: 'kategorie' };
    var werbeWort = finde(betreff, WERBUNG), dringWort = finde(text, DRINGEND), wichtigWort = finde(text, WICHTIG), fristWort = finde(text, FRIST);
    if (mail.liste && (werbeWort || (!dringWort && !wichtigWort)))
      return { gruppe: 'rauschen', grund: werbeWort ? 'Massenmail, Betreff enthält „' + werbeWort + '“' : 'Massenmail mit Abmeldelink (Newsletter oder Werbung)', regel: 'liste' };
    var istAntwort = /^\s*(re|aw|antw)\s*:/i.test(betreff); // eine Antwort an dich ist keine Werbung
    if (werbeWort && !dringWort && !istAntwort) return { gruppe: 'rauschen', grund: 'Betreff enthält „' + werbeWort + '“', regel: 'werbung' };
    var datum = baldigesDatum(text, jetzt);
    if (datum && (fristWort || dringWort || !auto))
      return { gruppe: 'heute', grund: 'Nennt den ' + datum.text + (datum.tage === 0 ? ' (heute)' : datum.tage === 1 ? ' (morgen)' : ' (übermorgen)'), regel: 'datum' };
    if (dringWort) return { gruppe: 'heute', grund: 'Enthält „' + dringWort + '“', regel: 'dringend' };
    var ordner = mail.ordner && mail.ordner !== 'Posteingang' ? mail.ordner : '';
    if (ordner && WICHTIGE_ORDNER.test(ordner) && !mail.liste)
      return auto ? { gruppe: 'info', grund: 'Automatisch, liegt im Ordner „' + ordner + '“', regel: 'ordner' }
                  : { gruppe: 'antwort', grund: 'Liegt im Ordner „' + ordner + '“', regel: 'ordner' };
    if (auto) return { gruppe: 'info', grund: wichtigWort ? 'Automatisch, enthält „' + wichtigWort + '“' : 'Automatische Nachricht ohne Frist', regel: 'automatisch' };
    var bitte = finde(text, BITTE);
    if (bitte) return { gruppe: 'antwort', grund: 'Bittet um Rückmeldung („' + bitte + '“)', regel: 'bitte' };
    if (istAntwort) return { gruppe: 'antwort', grund: 'Antwort einer Person auf deine Mail', regel: 'antwort' };
    if (wichtigWort) return { gruppe: 'antwort', grund: 'Person schreibt, enthält „' + wichtigWort + '“', regel: 'wichtig' };
    if (mail.liste) return { gruppe: 'info', grund: 'Verteiler-Mail ohne Frist', regel: 'liste' };
    return { gruppe: 'antwort', grund: 'Persönliche Mail, Regel unsicher', regel: 'rest' };
  }

  function gruppe(key) { return ALT[key] || key; }

  var api = { GRUPPEN: GRUPPEN, ALT: ALT, einordnen: einordnen, gruppe: gruppe, baldigesDatum: baldigesDatum };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.JarvisRegeln = api;
})(typeof window !== 'undefined' ? window : globalThis);
