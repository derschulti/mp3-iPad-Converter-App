# CLAUDE.md – WAV→MP3 PWA (iPad)

## Zweck
Offline-fähige Progressive Web App: konvertiert WAV- und M4A-Dateien **lokal im Browser** (kein Upload, kein Backend) in MP3. Zielgerät: iPad (Safari, „Zum Home-Bildschirm“), Touch-optimiert.

## Architektur
Reine statische Dateien, **kein Build-Schritt, kein Bundler, keine Laufzeit-Abhängigkeiten außer dem eingecheckten lamejs**.

| Datei | Rolle |
|---|---|
| `index.html` | UI-Gerüst, PWA-/iOS-Meta-Tags |
| `styles.css` | Dark-UI, Touch-Ziele ≥ 48 px, Safe-Area-Insets |
| `app.js` | UI-Logik: Dateiliste, sequenzielle Queue, Download (`<a download>`), SW-Registrierung, Offline-Badge, Tempo-Rechner (BPM→%) |
| `worker.js` | Web Worker: parst WAV, Downmix/Resample, kodiert mit lamejs, meldet Fortschritt, liefert MP3-Blob |
| `wav.js` | UMD-Modul (Worker **und** Node): WAV-Parser (PCM 8/16/24/32, Float 32/64, EXTENSIBLE), Resampling, Stereo-Downmix, Float→Int16 |
| `vendor/lame.min.js` | lamejs 1.2.1 (LGPL, Lizenz in `vendor/lamejs-LICENSE.txt`) – lokal eingebunden, nie per CDN |
| `sw.js` | Service Worker, cache-first, Precache aller App-Dateien |
| `manifest.json`, `icons/` | PWA-Manifest und Icons (`icon.svg` ist die Quelle der PNGs) |
| `.github/workflows/pages.yml` | Deployment auf GitHub Pages |
| `tests/` | `wav.test.js` (Node, Parser+Encoder), `e2e.js` (Playwright: Konvertierung + Offline-Reload), `make-icons.js` |

Datenfluss: Dateiauswahl → `File.arrayBuffer()` → (WAV: Worker parst selbst mit `parseWav`; M4A/AAC/MP4: `app.js` dekodiert per `decodeAudioData` und schickt PCM-Kanäle an den Worker) → Worker → ggf. Resample auf MP3-Rate (88,2/96 kHz → 44,1/48 kHz) → max. 2 Kanäle → `Mp3Encoder` → Blob → `URL.createObjectURL` → Download.

## Tech-Stack
Vanilla JS (ES5-Stil, IIFE, kein Modulsystem – bewusst, damit `importScripts` im Worker und Node-Tests ohne Tooling funktionieren), HTML5, CSS3, Service Worker, Web Worker, lamejs.

## Befehle
```bash
python3 -m http.server 8000      # lokal starten (SW braucht http://localhost oder HTTPS)
node tests/wav.test.js           # Unit-Test Parser + Encoder
node tests/e2e.js                # E2E inkl. Offline-Reload (Playwright vorinstalliert)
node tests/make-icons.js         # PNG-Icons aus icons/icon.svg neu erzeugen
```
Deployment: GitHub Pages über `.github/workflows/pages.yml` (Push auf `main` oder manuell; führt `tests/wav.test.js` aus und veröffentlicht nur App-Dateien, nicht `tests/`/Doku). **Neue App-Datei ⇒ auch die `cp`-Zeile im Workflow ergänzen.** Pfade sind relativ, Unterverzeichnis `/<repo>/` funktioniert. Es muss in den Repo-Einstellungen Pages → Source = „GitHub Actions“ gewählt sein.

## Konventionen
- Deutsch für UI-Texte, Doku und Commit-Nachrichten-Inhalt; Code-Bezeichner englisch.
- ES5-kompatibel (`var`, keine Module), 2 Leerzeichen Einrückung, Semikolons.
- Alle Pfade **relativ**. Keine externen Requests, keine CDNs, keine Tracking-/Analytics-Dienste.
- UI: Touch-Ziele mindestens 48 px; `[hidden]` ist per CSS erzwungen.

## Projektregeln
1. **Datenschutz:** Audio verlässt das Gerät nie.
2. **Neue/umbenannte/gelöschte App-Datei ⇒ `FILES` in `sw.js` anpassen und `VERSION` erhöhen.** Auch bei jeder Änderung an gecachten Dateien `VERSION` erhöhen, sonst sehen Nutzer die alte Version.
3. Vor Abschluss einer Änderung `node tests/wav.test.js` und `node tests/e2e.js` ausführen.
4. lamejs nicht modifizieren; Lizenzhinweis (LGPL, Footer + `vendor/`) beibehalten.
5. Entwicklung auf dem Branch `claude/eager-faraday-1wu56a`; kein Pull Request ohne ausdrückliche Aufforderung.

## ⚠️ Dauerregel: Dokumentation automatisch pflegen
**Bei jeder umgesetzten Änderung oder abgeschlossenen Aufgabe aktualisiere ich automatisch `HANDOFF.md`** (Status, erledigt, bekannte Probleme, nächste Schritte) – ohne dass der Nutzer dazu auffordern muss. **Bei strukturellen/architektonischen Änderungen** (neue Dateien, Stack, Befehle, Konventionen, Regeln) aktualisiere ich zusätzlich diese `CLAUDE.md`. Beides gehört in denselben Commit wie die Änderung.
