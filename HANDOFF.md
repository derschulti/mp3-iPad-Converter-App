# HANDOFF.md – Projektstatus

_Stand: 2026-12-15 · Branch: `claude/eager-faraday-1wu56a`_

## Status
Funktionsfähige, offline-fähige PWA (v1.0). Unit- und E2E-Tests laufen lokal grün (Chromium/Playwright). **Auf echtem iPad noch nicht getestet.**

## Abgeschlossen
- [x] WAV→MP3 komplett clientseitig (lamejs 1.2.1 lokal eingebunden, im Web Worker)
- [x] Eigener WAV-Parser: PCM 8/16/24/32 Bit, Float 32/64, EXTENSIBLE; Mehrkanal-Downmix; Resampling für 88,2/96 kHz etc.
- [x] Touch-UI: Mehrfachauswahl, Drag & Drop, Qualität (128–320 kbit/s), Fortschrittsbalken je Datei, „Laden“-Button, „Alle herunterladen“, Liste leeren
- [x] `manifest.json`, Icons (180/192/512 + SVG), Apple-Meta-Tags
- [x] Service Worker (cache-first, Precache aller Dateien), Badge „Offline bereit“
- [x] Tests: `tests/wav.test.js`, `tests/e2e.js` (inkl. Offline-Reload)
- [x] `CLAUDE.md` und `HANDOFF.md` angelegt
- [x] GitHub-Pages-Workflow `.github/workflows/pages.yml` vorbereitet (läuft bei Push auf `main`)

## Bekannte Probleme / Einschränkungen
- Nicht auf realem iPad/Safari verifiziert (Download-Verhalten, „Alle herunterladen“ löst mehrere Downloads nacheinander aus; Safari kann Rückfrage zeigen).
- Sehr große WAVs (> ~500 MB) können im iPad-Speicher knapp werden (komplette Datei wird in den RAM gelesen).
- Nur WAV als Eingang (kein ADPCM/komprimiertes WAV, kein AIFF/FLAC).
- Resampling ist linear (ohne Tiefpass) – für Ausnahmefälle (>48 kHz) ausreichend, nicht audiophil.
- Bitrate-Auswahl gilt für alle Dateien der Warteschlange zum Zeitpunkt des Starts je Datei.
- Deployment noch nicht aktiviert: Branch muss nach `main` gemergt und Pages-Source in den Repo-Einstellungen auf „GitHub Actions“ gestellt werden (siehe unten).

## Nächste Schritte
1. **Pages aktivieren:** Repo → Settings → Pages → Source „GitHub Actions“; Branch nach `main` mergen (löst Deployment aus) oder Workflow manuell starten. URL: `https://derschulti.github.io/mp3-iPad-Converter-App/`. Dann auf dem iPad in Safari öffnen → Teilen → „Zum Home-Bildschirm“, einmal online starten bis „Offline bereit“ erscheint, danach Flugmodus testen.
2. Optional: ZIP-Sammeldownload, Share-Sheet-Button (`navigator.share`), Streaming-Parsing für große Dateien.
3. Optional: Metadaten-/ID3-Tags, VBR-Modus, englische Lokalisierung.
