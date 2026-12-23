# Buzzer

Buzzer für Gameshows im Browser. Die Spielleitung öffnet ein Spiel, alle anderen treten per QR-Code oder
sechsstelligem Code bei. Gebaut mit Vue 3 und PeerJS, ohne eigenen Server.

## Starten

```bash
npm install
npm run dev
```

Seite öffnen, „Neues Spiel starten“. Im Dev-Betrieb zeigt der QR-Code automatisch auf die Netzwerkadresse
dieses Rechners. Handys im selben WLAN können ihn direkt scannen.

| Befehl | Zweck |
| --- | --- |
| `npm test` | Tests der Spiellogik mit simulierten Verzögerungen und falsch gehenden Uhren |
| `npm run build` | Typprüfung und Build nach `dist/` |
| `npm run preview` | Build lokal ansehen |

Jeder Push auf `main` testet, baut und veröffentlicht die App auf GitHub Pages
(`.github/workflows/pages.yml`). Dafür muss in den Repo-Einstellungen unter „Pages“ als Quelle
„GitHub Actions“ gewählt sein, sonst liefert GitHub den ungebauten Quellcode aus.

`dist/` läuft auf jedem statischen Hoster, auch in einem Unterordner. Mit HTTPS bleibt auf den Handys
zusätzlich der Bildschirm an.

## Wer war zuerst?

1. **Es zählt der Moment des Drückens.** Das Handy schickt den Unix-Zeitstempel der Berührung mit. Wann die
   Nachricht ankommt, ist für die Reihenfolge egal.
2. **Uhren werden abgeglichen.** Handyuhren gehen oft einige Millisekunden, manchmal Sekunden falsch. Die
   Spielleitung misst die Abweichung laufend (wie NTP) und rechnet sie heraus. In den Einstellungen
   abschaltbar, dann zählt der unveränderte Zeitstempel.
3. **Kein voreiliges Ergebnis.** Nach dem ersten Buzzer wird kurz bei allen Geräten nachgefragt, ob noch ein
   früherer unterwegs ist. Im WLAN dauert das wenige Millisekunden, höchstens 1,5 Sekunden. Kommt danach noch
   ein früherer an, wird die Reihenfolge sichtbar korrigiert.

Grenzen:

- Der Abgleich ist höchstens um die halbe Laufzeit falsch, im WLAN also um wenige Millisekunden. Liegt ein
  Abstand innerhalb dieser Genauigkeit, steht „Sehr knapp“ dabei.
- Der Zeitstempel kommt vom Gerät. Wer die App gezielt manipuliert, kann ihn fälschen.

## Szenen

Jede Szene hat eigene Buzzer (0 bis 12) mit Farbe, Text und An/Aus-Schalter, dazu einen Hauptschalter,
„Nach dem ersten Buzzer sperren“ und „Nur ein Buzzer pro Spieler“. Ein Szenenwechsel startet eine neue Runde.

- **Antwort änderbar:** Wer einen anderen Buzzer drückt, ersetzt damit seine Antwort. Für die Reihenfolge zählt
  dann der Zeitpunkt der Änderung. Möglich, bis die Buzzer gesperrt werden oder die nächste Runde beginnt.
- **Spielern das Ergebnis zeigen:** Ausgeschaltet sehen die Spieler nur, dass sie gebuzzert haben. Platz und
  Erster stehen dann nur bei der Spielleitung und werden gar nicht erst an die Geräte geschickt.

Szenen, Einstellungen und der Spielcode bleiben im Browser der Spielleitung gespeichert.

Tasten: `N` neue Runde, `A` Buzzer an/aus, `1` bis `9` Szene wechseln.

## Verbindung

Für den Verbindungsaufbau wird der kostenlose Server von PeerJS benutzt, danach laufen die Daten direkt
zwischen den Geräten. Das braucht Internet und klappt am zuverlässigsten, wenn alle im selben WLAN sind.
WLANs mit Client-Isolation (manche Gast- und Hotelnetze) blockieren direkte Verbindungen.

Eigene Server lassen sich in `.env.local` eintragen:

```
VITE_PEER_HOST=peer.example.com
VITE_PEER_PORT=443
VITE_PEER_PATH=/
VITE_PEER_SECURE=true
VITE_ICE_SERVERS=[{"urls":"turn:turn.example.com:3478","username":"…","credential":"…"}]
```

## Aufbau

- `src/lib/hostGame.ts`: Runde, Szenen, Auswertung (ohne PeerJS, daher testbar)
- `src/lib/clock.ts`, `src/lib/ranking.ts`: Uhrenabgleich und Sortierung
- `src/lib/useHostPeer.ts`, `src/lib/usePlayer.ts`: PeerJS-Verbindung beider Seiten
- `src/views/`, `src/components/`: Oberfläche
