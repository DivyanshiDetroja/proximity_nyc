import type { Agent, Pulse } from '../sim/agents';
import type { Venue } from '../data/venues';
import type { ClientPosition, DataProvider } from './types';

type WsMessage = { type: 'positions'; clients: ClientPosition[] };

export class WsProvider implements DataProvider {
  private ws: WebSocket | null = null;
  onPositions: ((clients: ClientPosition[]) => void) | null = null;

  constructor(url: string) {
    try {
      this.ws = new WebSocket(url);
    } catch (e) {
      console.warn('[WsProvider] invalid URL, running disconnected:', e);
      return;
    }
    this.ws.onmessage = (evt: MessageEvent<string>) => {
      try {
        const msg = JSON.parse(evt.data) as WsMessage;
        if (msg.type === 'positions' && this.onPositions) {
          this.onPositions(msg.clients);
        }
      } catch {
        // ignore malformed frames
      }
    };
    this.ws.onerror = () => console.warn('[WsProvider] connection error');
  }

  tick(_agents: Agent[], _reduce: boolean): void {
    // server drives positions; no client-side physics in WS mode
  }

  spawn(_venue: Venue, _n: number, _pulses: Pulse[]): Agent[] {
    // In production: server streams everyone within the venue geofence bounding box.
    // The FastAPI backend runs Redis GEOSEARCH on the same bounds stored in venues.ts.
    return [];
  }

  destroy(): void {
    this.ws?.close();
    this.ws = null;
  }
}
