# Missing Person Search & Risk Planner (Prototype v2)

A modular, browser-based prototype designed for UK policing training and local GitHub Pages testing.

> **Prototype only — not for live cases.** Do not enter real personal or operational data. All case log, checklist, and interview data stays in browser memory / `localStorage` only. Location/routing/weather queries are sent to public APIs (OpenStreetMap Nominatim, Overpass, OSRM, Open-Meteo).

## Included Features (9 of 10 upgrades; #4 excluded)
1. **Real pedestrian routing (OSRM)** for dementia home-return and bus-stop walking ETAs (with graceful straight-line fallback).
2. **Overpass & Nominatim resilience** with fallback Overpass mirrors, session caching by rounded coordinates, and retry/timeout handling.
3. **Time-aware search context** via Open-Meteo (temperature, wind, precipitation, sunrise/sunset, daylight indicator).
5. **Sectorised search tasking & exportable briefings** with `Unchecked` / `In progress` / `Cleared` status toggles and one-click clipboard / print briefing.
6. **Enhanced bus-stop & transit enrichment** querying OSM `route` relations around detected stops alongside node tags, separating static hints from live Traveline/Maps links.
7. **Auditability & versioned risk rationale** logging which triggers fired, timestamps, reviewer notes, and supervisor sign-off reminders.
8. **Repeat-missing pattern tracking (synthetic/local)** via a new **Case Log** tab showing episode timeline, LKP counts, and RHI completion status.
9. **Accessibility, offline readiness & mobile ergonomics** with a Night/High-Contrast mode toggle, Service Worker (`sw.js`) for UI caching, larger tap targets, and ARIA labels.
10. **Modular file structure & automated checks** (`index.html`, `styles.css`, `data.js`, `app.js`, `sw.js`, and `tests.js`).

## Running Locally
Because ES modules / Service Workers require HTTP (not `file://`), run a local server in this folder:
```bash
python3 -m http.server 8000
```
Then open `http://localhost:8000` in your browser, or push these files directly to GitHub Pages.

## Running Automated Checks
With Node.js installed:
```bash
node tests.js
```
