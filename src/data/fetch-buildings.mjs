#!/usr/bin/env node
// One-time script: fetch building footprints from OSM Overpass API.
// Run:  node src/data/fetch-buildings.mjs
// Output: src/data/buildings.geojson  (committed — no live calls at runtime)

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Bounding box: Columbus Circle / Lincoln Center area with ~200 m padding.
// S, W, N, E  (Overpass expects lat/lon order)
const BBOX = '40.7638,-73.9921,40.7760,-73.9689';

// Mirror of venues.ts — needed for building association.
const VENUES = [
  { id: 'mall',      lat: 40.7686, lng: -73.9831, ok: true,
    bounds: { n: 40.7691, s: 40.7681, w: -73.9841, e: -73.9821 } },
  { id: 'park',      lat: 40.7679, lng: -73.9755, ok: true,
    bounds: { n: 40.7688, s: 40.7670, w: -73.9791, e: -73.9719 } },
  { id: 'museum',    lat: 40.7679, lng: -73.9819, ok: true,
    bounds: { n: 40.7682, s: 40.7676, w: -73.9824, e: -73.9814 } },
  { id: 'plaza',     lat: 40.7725, lng: -73.9836, ok: true,
    bounds: { n: 40.7736, s: 40.7714, w: -73.9848, e: -73.9824 } },
  { id: 'cafe',      lat: 40.7706, lng: -73.9853, ok: true,
    bounds: { n: 40.7709, s: 40.7703, w: -73.9857, e: -73.9849 } },
  { id: 'bar',       lat: 40.7695, lng: -73.9870, ok: true,
    bounds: { n: 40.7698, s: 40.7692, w: -73.9874, e: -73.9866 } },
  { id: 'res-tower', lat: 40.7712, lng: -73.9886, ok: false,
    bounds: { n: 40.7715, s: 40.7709, w: -73.9890, e: -73.9882 } },
  { id: 'res-apts',  lat: 40.7661, lng: -73.9807, ok: false,
    bounds: { n: 40.7664, s: 40.7658, w: -73.9811, e: -73.9803 } },
];

// Ray-casting point-in-polygon  (coords: [[lon, lat], ...])
function pip(lng, lat, coords) {
  let inside = false;
  for (let i = 0, j = coords.length - 1; i < coords.length; j = i++) {
    const [xi, yi] = coords[i];
    const [xj, yj] = coords[j];
    if (((yi > lat) !== (yj > lat)) &&
        (lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function centroid(coords) {
  let sx = 0, sy = 0;
  for (const [x, y] of coords) { sx += x; sy += y; }
  return [sx / coords.length, sy / coords.length];
}

function dist2(ax, ay, bx, by) {
  return (ax - bx) ** 2 + (ay - by) ** 2;
}

// Synthesise a rectangular GeoJSON polygon from venue bounds.
function syntheticPolygon(id, b) {
  const ring = [
    [b.w, b.s], [b.e, b.s], [b.e, b.n], [b.w, b.n], [b.w, b.s],
  ];
  return {
    type: 'Feature',
    id: `synthetic/${id}`,
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: { osmId: null, building: 'yes', name: null, venueId: null, tier: 'other' },
  };
}

// ---- fetch ----
const query = `[out:json][timeout:30];(way["building"](${BBOX}););out body;>;out skel qt;`;

console.log('Querying Overpass API…');
const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  body: `data=${encodeURIComponent(query)}`,
  headers: {
    'Content-Type': 'application/x-www-form-urlencoded',
    'User-Agent': 'proximity-nyc-dev/1.0',
  },
});
if (!res.ok) throw new Error(`Overpass ${res.status}: ${await res.text()}`);
const data = await res.json();
console.log(`  ${data.elements.length} raw elements`);

// ---- build node map ----
const nodes = new Map();
for (const el of data.elements) {
  if (el.type === 'node') nodes.set(el.id, [el.lon, el.lat]);
}

// ---- ways → GeoJSON features ----
const features = [];
for (const el of data.elements) {
  if (el.type !== 'way' || !el.nodes?.length) continue;
  const coords = el.nodes.map(id => nodes.get(id)).filter(Boolean);
  if (coords.length < 4) continue;
  // Close ring if needed
  const first = coords[0], last = coords[coords.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) coords.push([...first]);

  features.push({
    type: 'Feature',
    id: `way/${el.id}`,
    geometry: { type: 'Polygon', coordinates: [coords] },
    properties: {
      osmId: `way/${el.id}`,
      building: el.tags?.building ?? 'yes',
      name: el.tags?.name ?? null,
      venueId: null,
      tier: 'other',
    },
  });
}
console.log(`  ${features.length} building polygons`);

// ---- associate venues with buildings ----
// Max centroid-fallback distance: ~120 m (≈ 0.0011° lat)
const MAX_DIST2 = 0.0012 ** 2;
const usedIds = new Set();

for (const venue of VENUES) {
  // 1. Point-in-polygon
  let matched = features.find(
    f => !usedIds.has(f.id) &&
         pip(venue.lng, venue.lat, f.geometry.coordinates[0])
  ) ?? null;

  // 2. Nearest centroid (within threshold)
  if (!matched) {
    let best = Infinity;
    for (const f of features) {
      if (usedIds.has(f.id)) continue;
      const [cx, cy] = centroid(f.geometry.coordinates[0]);
      const d = dist2(cx, venue.lng, cy, venue.lat);
      if (d < best && d < MAX_DIST2) { best = d; matched = f; }
    }
  }

  // 3. Synthesise from venue bounds if still nothing
  if (!matched) {
    console.warn(`  ${venue.id} → no OSM building found; synthesising from bounds`);
    matched = syntheticPolygon(venue.id, venue.bounds);
    features.push(matched);
  }

  matched.properties.venueId = venue.id;
  matched.properties.tier    = venue.ok ? 'allowed' : 'residential';
  usedIds.add(matched.id);
  console.log(`  ${venue.id.padEnd(12)} → ${matched.id} (${matched.properties.name ?? 'unnamed'})`);
}

// Sort: venue buildings last so they render on top in Leaflet
features.sort((a, b) => {
  const rank = { other: 0, residential: 1, allowed: 2 };
  return (rank[a.properties.tier] ?? 0) - (rank[b.properties.tier] ?? 0);
});

const geojson = { type: 'FeatureCollection', features };
const outPath = join(__dirname, 'buildings.geojson');
writeFileSync(outPath, JSON.stringify(geojson));
console.log(`\nWrote ${features.length} features → ${outPath}`);
