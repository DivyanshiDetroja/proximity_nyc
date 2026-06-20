import { spawnAt, step } from '../sim/agents';
import type { Agent, Pulse } from '../sim/agents';
import type { Venue } from '../data/venues';
import type { DataProvider } from './types';

export class MockProvider implements DataProvider {
  tick(agents: Agent[], reduce: boolean): void {
    step(agents, reduce);
  }

  spawn(venue: Venue, n: number, pulses: Pulse[]): Agent[] {
    return spawnAt(venue, n, pulses);
  }

  destroy(): void {}
}
