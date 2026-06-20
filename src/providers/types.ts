import type { Agent, Pulse } from '../sim/agents';
import type { Venue } from '../data/venues';

export interface ClientPosition {
  id: string;
  lat: number;
  lng: number;
  venueId: string;
}

export interface DataProvider {
  tick(agents: Agent[], reduce: boolean): void;
  spawn(venue: Venue, n: number, pulses: Pulse[]): Agent[];
  // WsProvider sets this; MockProvider leaves it undefined.
  // Assign before the first WS message arrives to receive positions.
  onPositions?: ((clients: ClientPosition[]) => void) | null;
  destroy(): void;
}
