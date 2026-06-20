import { useState, useRef } from 'react';
import MapView from './map/MapView';
import InteriorView from './interior/InteriorView';
import type { Venue } from './data/venues';
import type { Agent, Pulse } from './sim/agents';
import type { SimStats } from './sim/proximity';

export default function App() {
  const [venue, setVenue] = useState<Venue | null>(null);

  // Shared sim state — persists across map ↔ interior transitions.
  // InteriorView syncs its pixel-space agents back to lat/lng on exit
  // so they remain visible on the map when the user returns.
  const agentsRef   = useRef<Agent[]>([]);
  const pulsesRef   = useRef<Pulse[]>([]);
  const pairsRef    = useRef<Map<number, { ev: boolean; matched: boolean }>>(new Map());
  const simStatsRef = useRef<SimStats>({ encounters: 0, matches: 0 });

  return venue
    ? <InteriorView
        venue={venue}
        agentsRef={agentsRef}
        pairsRef={pairsRef}
        onBack={() => setVenue(null)}
      />
    : <MapView
        onEnterVenue={setVenue}
        agentsRef={agentsRef}
        pulsesRef={pulsesRef}
        pairsRef={pairsRef}
        simStatsRef={simStatsRef}
      />;
}
