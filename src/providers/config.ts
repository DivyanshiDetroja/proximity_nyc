// Flip USE_WS to true and set WS_URL to point at your FastAPI + Redis backend.
// The server should stream: { type: "positions", clients: [{id, lat, lng, venueId}] }
export const USE_WS: boolean = false;
export const WS_URL = 'ws://localhost:8000/ws/positions';
