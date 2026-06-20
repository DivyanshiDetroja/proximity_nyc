import type { Map as LeafletMap } from 'leaflet';
import { M_LAT, mPerDegLng } from './agents';
import type { Agent, Pulse } from './agents';

export interface PairState {
  ev: boolean;
  matched: boolean;
}

export interface Link {
  ai: Agent;
  aj: Agent;
  t: number; // closeness 0–1, used for line opacity and width
}

export interface SimStats {
  encounters: number;
  matches: number;
}

// Runs O(n²) proximity detection.
// Sets sx/sy/mx/my on each agent, finds connection links, fires match events,
// and appends bloom pulses. Uses pair hysteresis: a pair must separate beyond
// 1.3× range before it can be counted again.
export function detect(
  agents: Agent[],
  pairs: Map<number, PairState>,
  pulses: Pulse[],
  map: LeafletMap,
  range: number,
  prob: number,
  stats: SimStats,
): { links: Link[]; mlinks: Link[]; nearCount: number } {
  const center = map.getCenter();
  const mLng = mPerDegLng(center.lat);
  const n = agents.length;
  const r2 = range * range;
  const links: Link[] = [];
  const mlinks: Link[] = [];
  let nearCount = 0;

  for (let i = 0; i < n; i++) {
    const a = agents[i]!;
    const pt = map.latLngToContainerPoint([a.lat, a.lng]);
    a.sx = pt.x;
    a.sy = pt.y;
    a.mx = (a.lng - center.lng) * mLng;
    a.my = (a.lat - center.lat) * M_LAT;
    a.near = false;
  }

  for (let i = 0; i < n; i++) {
    const ai = agents[i]!;
    for (let j = i + 1; j < n; j++) {
      const aj = agents[j]!;
      const dx = ai.mx - aj.mx;
      const dy = ai.my - aj.my;
      const dd = dx * dx + dy * dy;
      const key = i * 8192 + j;

      if (dd < r2) {
        ai.near = true;
        aj.near = true;
        const t = 1 - Math.sqrt(dd) / range;

        let st = pairs.get(key);
        if (!st) {
          st = { ev: false, matched: false };
          pairs.set(key, st);
        }
        if (!st.ev) {
          st.ev = true;
          stats.encounters++;
          if (Math.random() < prob) {
            st.matched = true;
            stats.matches++;
            ai.warm = 1;
            aj.warm = 1;
            pulses.push({
              lat: (ai.lat + aj.lat) / 2,
              lng: (ai.lng + aj.lng) / 2,
              age: 0,
              big: true,
            });
          }
        }
        (st.matched ? mlinks : links).push({ ai, aj, t });
      } else if (dd > r2 * 1.69) {
        // 1.3× hysteresis: only reset pair once they're clearly apart
        pairs.delete(key);
      }
    }
  }

  for (const a of agents) {
    if (a.near) nearCount++;
  }

  return { links, mlinks, nearCount };
}
