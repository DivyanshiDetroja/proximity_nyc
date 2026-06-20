# Proximity NYC

A local, desktop-only B2B tool for an Apple Store rep. Shows simulated clients milling around real Columbus Circle venues; highlights connections and matches as people come within range.

---

## Run

```bash
npm install
npm run dev          # http://localhost:5173
```

---

## How it works

- **City map** — tap a venue building or dot to open its interior view. Agents that were already there are shown. Hit **clear** to wipe everyone.
- **Interior view** — spawns people with **+ people**. Sliders control match probability, crowd size, and proximity range. Agents persist when you navigate back to the map.
- **Buildings** — warm amber outlines = allowed third places. Muted rose = residential (off-limits). Dim grid = everything else.

---

## Re-fetch building footprints

Buildings are pre-fetched from the Overpass API and committed as `src/data/buildings.geojson`. To regenerate (e.g. after changing the bounding box in the script):

```bash
node src/data/fetch-buildings.mjs
```

Requires internet access. The script hits `overpass-api.de` with a `User-Agent` header — do not remove it or the API returns 406.

---

## Switch to a real backend

All client positions come from `MockProvider` (local Brownian sim) by default. To use a FastAPI + Redis GEOSEARCH backend:

1. Open `src/providers/config.ts`
2. Set `USE_WS = true` and point `WS_URL` at your server
3. Wire the `onPositions` callback in `src/map/MapView.tsx` (look for the `[WsProvider]` console.log) to convert `ClientPosition[]` into agents

The server should stream:
```json
{ "type": "positions", "clients": [{ "id": "…", "lat": 0.0, "lng": 0.0, "venueId": "…" }] }
```

Venue bounding boxes (used for Redis GEOSEARCH) are in `src/data/venues.ts`.
