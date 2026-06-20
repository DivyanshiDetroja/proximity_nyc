import type { Bounds, Venue } from '../data/venues';

export const M_LAT = 111320;
export const mPerDegLng = (lat: number): number =>
  111320 * Math.cos((lat * Math.PI) / 180);

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export interface Agent {
  lat: number;
  lng: number;
  venueId: string;
  bounds: Bounds;
  hLat: number; // venue center — pull target
  hLng: number;
  vx: number;
  vy: number;
  near: boolean;
  warm: number;
  // screen coords set each frame by detect()
  sx: number;
  sy: number;
  // metric coords relative to map center, set each frame by detect()
  mx: number;
  my: number;
}

export interface Pulse {
  lat: number;
  lng: number;
  age: number;
  big: boolean;
}

function isInsideBounds(lat: number, lng: number, b: Bounds): boolean {
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}

// Spawns n agents uniformly within the venue's bounding box geofence.
export function spawnAt(venue: Venue, n: number, pulses: Pulse[]): Agent[] {
  const agents: Agent[] = [];
  for (let i = 0; i < n; i++) {
    agents.push({
      lat: rand(venue.bounds.south, venue.bounds.north),
      lng: rand(venue.bounds.west, venue.bounds.east),
      venueId: venue.id,
      bounds: venue.bounds,
      hLat: venue.lat,
      hLng: venue.lng,
      vx: 0,
      vy: 0,
      near: false,
      warm: 0,
      sx: 0,
      sy: 0,
      mx: 0,
      my: 0,
    });
  }
  pulses.push({ lat: venue.lat, lng: venue.lng, age: 0, big: false });
  return agents;
}

// Advances all agents one frame.
// Agents drift randomly within their geofence; outside it they are pulled back.
export function step(agents: Agent[], reduce: boolean): void {
  const MAX = reduce ? 1.2 : 3.2;
  for (const a of agents) {
    const mLng = mPerDegLng(a.lat);
    const dxm = (a.hLng - a.lng) * mLng;
    const dym = (a.hLat - a.lat) * M_LAT;
    const d = Math.hypot(dxm, dym) || 1;
    const inside = isInsideBounds(a.lat, a.lng, a.bounds);
    const pull = inside ? 0.18 : 0.9;
    a.vx += (dxm / d) * pull;
    a.vy += (dym / d) * pull;
    if (!reduce) {
      a.vx += (Math.random() - 0.5) * 1.1;
      a.vy += (Math.random() - 0.5) * 1.1;
    }
    a.vx *= 0.92;
    a.vy *= 0.92;
    const sp = Math.hypot(a.vx, a.vy);
    if (sp > MAX) {
      a.vx = (a.vx / sp) * MAX;
      a.vy = (a.vy / sp) * MAX;
    }
    a.lng += a.vx / mLng;
    a.lat += a.vy / M_LAT;
    if (a.warm > 0) a.warm -= 0.012;
  }
}
