# Proximity Engine — Build Spec

## What this is
A real-time, map-based proximity product modeled on an "meet people nearby, in person" app. People gather at real public venues on a map of New York. When two come within range a connection forms, and some connections become matches. Check-ins are allowed only in public **third places** (parks, cafés, malls, museums, plazas, bars). Private homes are off-limits.

There is a working single-file prototype: **`proximity_nyc.html`**. It is the **source of truth** for the visual language, the proximity/matching math, the venue model, and the controls. Read it first and preserve its look and behavior. This spec adds two features and turns it into a proper React project.

## Goal
Turn the prototype into a clean **Vite + React + TypeScript** app, preserving its aesthetic and logic, and add:
1. **Building outlines** — venues drawn as real building footprints on the map, not just dots.
2. **Click a building to expand into an interior view** — clicking an allowed venue "opens" it into a focused interior where the people inside are shown clearly, with their connections and matches up close. Residential buildings cannot be entered; they show the third-places reminder instead.

## Tech stack
- Vite + React 18 + TypeScript (strict mode).
- Map: **Leaflet** (vanilla, wrapped in a React component) with the **CARTO dark** raster basemap: `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png` (no API key).
- Building footprints: **real OSM data**. Include a one-time Node script that queries the **Overpass API** for `building` ways within the area bounding box and writes `src/data/buildings.geojson`. The app loads that static file — no live Overpass calls at runtime.
- People / connections / matches: rendered on a `<canvas>` overlay (city view) and a dedicated canvas (interior view), exactly as in the prototype.
- No backend needed to run. Include a data-provider seam (below) so it can optionally consume a real WebSocket engine.
- No API keys, no paid services.

## Suggested structure
```
src/
  data/      venues.ts, buildings.geojson, fetch-buildings.mjs (Overpass script)
  map/       MapView.tsx (Leaflet + footprints + dot overlay)
  interior/  InteriorView.tsx (expanded building interior)
  sim/       provider.ts (MockProvider | WsProvider), proximity.ts, agents.ts
  ui/        Controls.tsx, Stats.tsx, Toast.tsx, tokens.css
  App.tsx, main.tsx
index.html, vite.config.ts, package.json, tsconfig.json, README.md
```

## Data / engine seam
Live client positions come through a Provider interface, so the app runs standalone (mock) or against a real engine.
```ts
type Client = { id: string; lat: number; lng: number; venueId?: string };
interface Provider {
  start(onPositions: (clients: Client[]) => void): void;
  stop(): void;
}
```
- **MockProvider (default):** simulates people gathering at venues and milling within ~70 m, exactly like the prototype. Spawning N people at a venue is a method on the mock state.
- **WsProvider (optional):** connects to a WebSocket and maps incoming messages to `Client[]`. Target contract (adjust to the real backend):
```json
{ "type": "positions", "clients": [ { "id": "c1", "lat": 40.7686, "lng": -73.9831, "venueId": "mall" } ] }
```
The real engine is FastAPI + Redis GEOADD/GEOSEARCH + WebSockets; it can emit positions and, optionally, GEOSEARCH proximity pairs. Matching probability and the venue rules stay in the front end as product logic. Keep the provider swap behind a single config flag.

## Venues
Curated list of `{ id, name, type, lat, lng, allowed }`. Types: mall, park, museum, plaza, café, bar (allowed); residential (not allowed). Use the **same eight venues as the prototype** (Columbus Circle area) — copy them from `proximity_nyc.html`. Associate each venue with a building footprint by matching to the nearest OSM building polygon (point-in-polygon, else nearest centroid). If none is found, synthesize a small rounded-rectangle footprint at the point.

## City view
- Real NYC dark map, fit to the venues.
- **Building outlines:** draw all footprints from `buildings.geojson` as thin, low-opacity outlines so the city reads as built up. Highlight venue buildings — allowed venues get a warm outline and soft fill, residential gets a muted/locked outline. Venue buildings are clickable with a hover state.
- People are ivory dots with a soft glow; connections are warm lines (brighter the closer); matches are brighter steady links plus a bloom pulse on formation — all per the prototype.
- Clicking an **allowed** venue building → expand into its interior view.
- Clicking a **residential** building → do not enter; show the third-places reminder toast and pulse the allowed venues. Same copy as the prototype.
- Controls (same as prototype): match chance (probability), people per venue (spawn count), range (meters). Clear resets.
- Stats: people, in range, matches, match rate.

## Interior view (new)
- Triggered by clicking an allowed venue building. Animate the building "opening": the footprint expands/zooms to fill the screen (or a smooth transition into a dedicated interior canvas) while the city dims behind it.
- Render a clean, **abstract interior** sized to the screen — a stylized floor area for that venue. Optional per-type flavor (mall = a few "shop" zones; park = organic open zones with paths; café = clustered tables; museum/plaza/bar = simple zones). Keep it minimal and in the design system. Do **not** attempt real floor plans.
- Populate it with the people currently at that venue, shown larger and clearer than on the map, milling within the interior. Their connections and matches render prominently up close; new matches still pulse and count.
- Header: venue name + type, plus live counts (people inside, connections live, matches). A clear **back** control returns to the city map.
- Residential buildings have no interior (privacy) — they only ever show the reminder.

## Matching logic (preserve from prototype)
- A pair "encounters" when within range (meters). On a new encounter, with probability `p` it becomes a match, else a transient connection. Use hysteresis so a hovering pair is not recounted until it separates beyond ~1.3× range.
- Track cumulative encounters and matches; show match rate = matches / encounters. Range and probability are live-adjustable.
- Proximity by geographic distance in the city view (equirectangular over the small area, as in the prototype); by scaled interior-pixel distance in the interior view.

## Design system (copy exactly from the prototype)
- Palette: `--bg:#100c1a; --ink:#efe9dd; --ink-dim:#8c86a0; --ink-faint:#5b566e; --line:#2a2540; --spark-a:#ffd29a; --spark-b:#ff9e5c`. Twilight base, warm amber for connections/matches, cool muted for residential.
- Type: **Instrument Serif** (display/headings), **Space Mono** (labels, data, controls).
- Tone: calm, minimal, premium. The warm "spark" moments are the only bright accent; everything else stays quiet. Crisp canvas (devicePixelRatio scaling). Respect `prefers-reduced-motion`. Visible keyboard focus. Responsive down to mobile.

## Acceptance criteria
- `npm install` then `npm run dev` starts with no console errors; the app loads on the NYC map with building outlines and an initial crowd at two venues.
- Clicking an allowed venue building opens its interior view with the people inside, their connections, and matches; back returns to the map.
- Clicking a residential building shows the third-places reminder and does not enter.
- Match chance, people/venue, and range sliders work live; match rate tracks the probability over time; clear resets.
- Look and motion match the prototype's twilight / warm-spark system.
- Default run needs no API keys and no backend; the WsProvider seam exists and is documented in the README.

## Build order
1. Scaffold Vite React TS; add `tokens.css` and fonts; port the design system.
2. Bring up MapView with CARTO tiles + venues as dots; port the canvas dot/connection/matching overlay and the controls/stats from the prototype (parity first).
3. Add the Overpass fetch script; generate `buildings.geojson`; render building outlines; highlight and make venue buildings clickable; wire the residential block.
4. Add InteriorView (expand on click, interior layout, people inside, connections/matches, back).
5. Add the Provider seam (MockProvider default, WsProvider stub + README notes).
6. Polish: transitions, reduced motion, responsiveness, README.

## Stretch (optional)
- Real per-venue interiors informed by OSM (entrances, building shape driving the interior outline).
- Server-computed proximity via Redis GEOSEARCH emitted over WS, with the front end only rendering.
- A small "presence over time" sparkline per venue.
