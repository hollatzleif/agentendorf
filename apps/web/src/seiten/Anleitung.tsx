import { linkKlick } from '../router';
import { Em } from '../apple/wissen-teile';

/**
 * „So nutzt du das Dorf“ (Nacht 18./19.11.): der Tages- und Wochenrhythmus mit den Bausteinen der App –
 * kurz, mit Links. Kein Handbuch, sondern ein Vorschlag, wie alles zusammenspielt.
 */
const L = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} onClick={linkKlick}>
    {children}
  </a>
);

export function Anleitung() {
  return (
    <article className="karte anleitung">
      <h1>So nutzt du das Dorf</h1>
      <p className="leise">Ein Vorschlag für den Rhythmus – nimm, was dir hilft. Alles geht auch per Telegram (/hilfe).</p>

      <h2>
        <Em e="☀️" /> Morgens (5 Minuten)
      </h2>
      <ol>
        <li>
          <b>Morgenzeitung</b> lesen (Telegram, 06:30): Termine, Fristen, ⭐ Wichtiges, Wochenziele, Gewohnheiten.
        </li>
        <li>
          <b>🧭 Tag planen</b> (Knopf in der Zeitung, /plan oder auf <L href="/heute">Heute</L>): die wichtigsten To-dos landen als Blöcke in freien Kalenderlücken – du wählst, was eingetragen wird.
        </li>
        <li>
          Liegt etwas Überfälliges herum: <b>🧹 Aufräumen</b> (/aufraeumen) – heute, morgen, nächste Woche oder weg.
        </li>
        <li>
          Die <b>Tagesleiste</b> über den Terminen auf <L href="/heute">Heute</L> zeigt auf einen Blick, wo heute noch Platz ist (gestrichelt = frei).
        </li>
      </ol>

      <h2>
        <Em e="🍅" /> Tagsüber
      </h2>
      <ul>
        <li>
          Nicht lange überlegen: <b>👉 Jetzt dran</b> auf „Heute“ (Telegram: <b>/jetzt</b> oder „👉 Was zuerst?“ unter der Morgenzeitung) zeigt, was in die Zeit bis zum nächsten Termin passt – „🍅 Los“.
        </li>
        <li>
          Am wichtigsten To-do mit <b>🍅 Fokus</b> arbeiten – am besten im <L href="/fokus">Vollbild</L>. Telegram hält solange Meldungen zurück; danach fragt es, ob das To-do erledigt ist. Im Vollbild: <b>💭 Gedanken parken</b> (Enter – landet in der Tagesnotiz) und <b>🔊 Rauschen</b> gegen Ablenkung.
        </li>
        <li>
          Gedanken sofort festhalten: <b>„notiz: …“</b> in Telegram oder Strg/⌘+K → „notiz …“. Aufgaben: <b>„todo: …“</b>, auch „… jeden Montag“.
        </li>
        <li>
          Realistisch planen: am To-do <b>⏱ Dauer</b> schätzen (Telegram: „/todo Referat üben 45 min“) – „Heute“ warnt, wenn die geplanten To-dos nicht bis 22 Uhr passen.
        </li>
        <li>
          Wartest du auf jemanden? „Note Mathe <b>wartet auf</b> Prof. Müller“ – das To-do ruht unter <b>⏳ Wartet auf</b>, bis der Tag zum Nachfassen da ist (Datum im To-do).
        </li>
        <li>
          Große Abgabe in zwei Wochen? Im To-do-Brett <b>🪜</b> verteilt sie rückwärts in Etappen bis zur Frist – daraus wird automatisch ein Projekt mit Fortschritt.
        </li>
        <li>
          <b>🧠 / 🪶 Energie</b> am To-do (im Brett beim Bearbeiten): „Jetzt dran“ schlägt Schweres in deiner besten Tageszeit vor (Rathaus → Statistik), Leichtes abends und in kurzen Lücken.
        </li>
        <li>
          Am PC: <b>n</b> neues To-do, <b>f</b> Fokus, <b>g w</b> Wochenplan, <b>?</b> alle Tastenkürzel.
        </li>
        <li>
                    Großes To-do, kein Anfang? <b>☑ +</b> am To-do → Teilschritte eintragen oder <b>✂️ Vorschlagen</b> lassen. „Heute“ zeigt dann nur den nächsten Schritt. Notizen werden unter Rathaus → Notizen mit <b>→ To-do</b> zur Aufgabe.
        </li>
        <li>
          Zeitgebundenes: <b>/erinner morgen 9 Uhr …</b> – der Kirchturm läutet, Telegram meldet sich.
        </li>
        <li>
          Lernen: <L href="/gebaeude/Uni?reiter=karten">Karteikarten</L> (/karten) in Pausen; vor Prüfungen fragt der Prüfungs-Wächter nach einem Lernplan.
        </li>
      </ul>

      <h2>
        <Em e="🌙" /> Abends (2 Minuten)
      </h2>
      <ol>
        <li>
          <b>Tagesabschluss</b> (Telegram, 21:00): Erledigtes, Fokus, was morgen fällig ist. Früher fertig? <b>/morgen</b> zeigt den nächsten Tag jederzeit – samt Warnung, wenn sich Termine überschneiden.
        </li>
        <li>
          <b>⭐ Was ist morgen wichtig?</b> antippen – dann steht es morgen ganz oben.
        </li>
        <li>
          <b>🔁 Gewohnheiten</b> abhaken und <b>💭 Wie war dein Tag?</b> – ein Tipp.
        </li>
      </ol>
      <p>
        Lieber am PC? <L href="/abschluss">Tag abschließen</L> macht das Gleiche auf einer Seite – plus Liegengebliebenes neu verteilen und den Kopf in die Tagesnotiz leeren (ab 19 Uhr auf „Heute“ verlinkt).
      </p>

      <h2>
        <Em e="🗓️" /> Sonntags (10 Minuten)
      </h2>
      <p>
        Alles auf einer Seite: <L href="/planen">Woche planen</L> führt durch die vier Schritte.
      </p>
      <ol>
        <li>
          <b>Wochenrückblick</b> (18:30): Bilanz von Zielen, Gewohnheiten, Fokus, Stimmung – und Vorschläge.
        </li>
        <li>
          Vorschläge mit einem Tipp als <b>🎯 Wochenziele</b> übernehmen – oder auf <L href="/heute">Heute</L> selbst drei setzen.
        </li>
        <li>
          Woche verteilen im <L href="/gebaeude/Marktplatz?reiter=wochenplan">Wochenplan</L>: To-dos aus dem Eingang auf die Tage ziehen oder mit <b>✨ Woche verteilen</b> vorschlagen lassen – die Leiste zeigt, welcher Tag schon voll ist.
        </li>
        <li>
          Ein Blick auf die <L href="/gebaeude/Rathaus?reiter=statistik">Statistik</L> und ins Dorf: Je aktiver die Woche, desto mehr blüht es. 🌸 Ab ein paar Wochen Stimmung zeigt <b>💡 Was gute Tage ausmacht</b>, was deine guten Tage gemeinsam haben.
        </li>
        <li>
          <b>📁 Projekte</b> (<L href="/gebaeude/Marktplatz?reiter=projekte">Marktplatz → Projekte</L>, /projekte): To-dos mit derselben <b>Gruppe</b> sind ein Projekt – mit Fortschritt, nächstem Schritt und „💤 ruht“, wenn eine Woche nichts passiert ist.
        </li>
      </ol>

      <h2>
        <Em e="🎓" /> Im Semester
      </h2>
      <ul>
        <li>
          Je Fach ein <b>Lernziel pro Woche</b> (🎯 auf der Fach-Karte) – <b>/lernen</b> in Telegram startet den Pomodoro dafür. Vor Prüfungen: <L href="/gebaeude/Uni?reiter=pruefungen">Prüfungs-Cockpit</L>.
        </li>
        <li>
          Uni-Fristen kommen von selbst als To-dos; <b>📅 am To-do</b> plant Lernzeit oder einen ganzen Lernplan bis zur Prüfung.
        </li>
        <li>
          <L href="/gebaeude/Uni?reiter=noten">Noten & ECTS</L> eintragen – Schnitt und Fortschritt rechnet das Dorf.
        </li>
        <li>„Karteikarten erstellen“ macht aus deinen Folien abfragbare Karten.</li>
      </ul>

      <h2>
        <Em e="🖥️" /> Edgar – dein Assistent am PC
      </h2>
      <ul>
        <li>
          <b>Edgar</b> ist ein eigenes Programm für Windows, das neben dem Agentendorf läuft (auch, wenn das Dorf zu ist). Er lebt als 3D-Figur auf dem Xeneon Edge, denkt mit deinem Claude-Abo (<code>claude</code> auf dem PC) und bedient das Dorf mit einem eigenen Schlüssel: To-dos, Termine, Wecker, Notizen, Aufträge ans Rathaus.
        </li>
        <li>
          <b>Einrichten</b> unter <L href="/einstellungen?bereich=geraete#edgar">Einstellungen → Edgar & Geräte</L>: Edgar herunterladen und installieren, einmal Claude Code installieren und anmelden, dann in Edgar Dorf-Adresse und Code eintragen. Danach startet er beim Anmelden von selbst; der Knopf „Edgar“ oben rechts holt ihn nach vorn. Neue Versionen holt er sich von selbst; sofort geht es in seinen Einstellungen unter „Programm“ → „Nach Update suchen“.
        </li>
        <li>
          <b>Am PC</b>: Programme und Spiele startet er direkt („starte Baldur’s Gate“), ebenso Musik und Lautstärke („Pause“, „nächstes Lied“, „Spotify leiser“), eine Seite im Browser und „hol Discord nach vorn“. Ansehen, klicken und tippen erst, wenn du sein Vorhaben erlaubst (oder ihm in seinen Einstellungen freie Hand gibst); solange hat der Bildschirm einen roten Rahmen. Not-Aus: <code>Strg+Umschalt+Alt+Leertaste</code>, Maus in die Ecke oben links oder der rote Knopf. Passwortmanager, Banking, Wallets, Terminal und das Dorf fasst er nie an; jede Tat steht im Protokoll. Ob an deinem PC alles geht, zeigt die „PC-Probe“ in seinen Einstellungen.
        </li>
        <li>
          <b>Widgets</b>: Edgar kann sich kleine Bedienfelder selbst bauen und auf seiner Bühne zeigen („bau mir ein Widget, das …“). Sie bleiben im Regal (Knopf mit den vier Kästchen oben in seinem Fenster) und gehen danach ohne ihn – ein Tipp genügt. Mitgeliefert sind „Musik“ (was läuft, Zurück/Pause/Weiter, Lautstärke) und „Lautstärke“ (ein Regler je Programm); „zeig den Mixer“ holt ihn auf die Bühne. Widgets laufen in einem Käfig ohne Internet und ohne Zugriff auf seinen Chat; will eines Programme starten oder Seiten öffnen, fragt es dich einmal. Er kann dir auch ein Bildschirmfoto mit markierter Stelle zeigen („wo muss ich klicken?“).
        </li>
        <li>
          <b>Sofort, ohne Nachdenken</b>: Die Knöpfe über seiner Eingabe handeln direkt („To-dos“ legt die Karte auf die Bühne, „Pomodoro“ startet ihn). Dasselbe gilt für kurze Befehle, getippt oder gesprochen: „pause“, „lauter“, „Spotify leiser“, „hol Spotify“, „start Steam“, „timer 10“, „todo Milch kaufen“, „notiz …“, „zeig Mixer“ – sie stehen als Zeile mit Blitz im Verlauf und gehen auch, während Edgar an etwas anderem arbeitet. Alles andere beantwortet er wie bisher – auch ein einzelnes Wort, wenn er dich gerade etwas gefragt hat. Läuft schon ein Pomodoro, zeigt der Knopf nur die Uhren (er fängt nicht von vorn an). Eigene Knöpfe legt er dir an („mach mir einen Knopf, der Spotify startet und die To-dos zeigt“): Du siehst vorher, was der Knopf tut, und tippst „Anlegen“. Löschen in seinen Einstellungen unter „Griffbrett“.
        </li>
        <li>
          <b>Markieren → Edgar → Einfügen</b>: Markier irgendwo einen Text und drück <code>Strg+Umschalt+Alt+E</code> – Edgar kommt nach vorn und hat das Markierte dabei (was du vorher kopiert hattest, liegt danach wieder in der Zwischenablage; ist nichts markiert, nimmt er, was du zuletzt kopiert hast). Sag ihm, was er damit tun soll. Unter dem Textblock in seiner Antwort steht „In … einfügen“: Ein Tipp setzt den Block in das Fenster, aus dem du ihn geholt hast, und der Knopf zeigt, wo er gelandet ist. Die Zwischenablage fasst das Programm nur bei deinem Kürzel und deinem Tipp an – Edgar selbst nie. Nicht in Terminals und gesperrten Fenstern; in VS Code und Fernsteuerungen kopierst du selbst, und eingefügt wird dort nur eine einzelne Zeile. Abschalten in seinen Einstellungen unter „Am PC“.
        </li>
        <li>
          <b>Wenn du weg bist</b> (abgemeldet, PC gesperrt, länger keine Eingabe oder „Ich gehe“ in seinem Fenster), meldet er sich in Telegram. Schreib ihm dann mit <code>/edgar …</code> oder antworte auf seine Nachricht; will er dafür etwas am PC tun, bekommst du „Erlauben/Nein“ (10 Minuten gültig). Zurück am PC zeigt er dir, was er erledigt hat.
        </li>
        <li>
          <b>Er meldet sich von selbst</b>, aber leise: ein Termin in zehn Minuten, eine Frist heute, eine neue Freigabe, eine Mail, die eine Antwort braucht, oder ein fertiger Auftrag ans Rathaus stehen als kurze Zeile über seinem Eingabefeld (höchstens drei, „Zeigen“ oder ✕). In deinem Vault sucht und liest er selbst.
        </li>
        <li>
          <b>Von überall</b>: <code>Strg+Umschalt+Alt+E</code> holt ihn nach vorn und gibt ihm mit, was du gerade kopiert hast. <code>Strg+Umschalt+Alt+S</code> – sprechen, noch einmal drücken zum Senden (oder das Mikro im leeren Eingabefeld).
        </li>
        <li>
          Sein Gedächtnis pflegt er in <code>Rathaus/edgar/memory.md</code>; wie er sein soll, schreibst du in <code>Rathaus/edgar/personality.md</code>.
        </li>
      </ul>

      <h2>
        <Em e="🔌" /> Was fehlt noch?
      </h2>
      <p>
        Unter <L href="/einstellungen#anschluesse">Einstellungen → Anschlüsse</L> siehst du, was verbunden ist – und den Befehl für den Server, falls nicht (z. B. Google-Kalender für Tag planen und Lernplan).
      </p>
    </article>
  );
}
