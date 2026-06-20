export type VenueType = 'mall' | 'park' | 'museum' | 'plaza' | 'café' | 'bar' | 'residential';

export interface Bounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface Venue {
  id: string;
  name: string;
  type: VenueType;
  lat: number;
  lng: number;
  ok: boolean;
  // Geographic bounding box — the geofence for this venue.
  // Simulated clients spawn and mill within this box.
  // In production, replace MockProvider with WsProvider + Redis GEOSEARCH box queries
  // scoped to these same bounds.
  bounds: Bounds;
}

// Columbus Circle / Lincoln Square area venues.
// Bounds are approximate real footprints in WGS-84 decimal degrees.
// At lat ~40.77: 0.0001° lat ≈ 11 m, 0.0001° lng ≈ 8.4 m
export const VENUES: Venue[] = [
  {
    id: 'mall',
    name: 'The Shops at Columbus Circle',
    type: 'mall',
    lat: 40.7686,
    lng: -73.9831,
    ok: true,
    bounds: { north: 40.7691, south: 40.7681, west: -73.9841, east: -73.9821 },
  },
  {
    id: 'park',
    name: 'Central Park South',
    type: 'park',
    lat: 40.7679,
    lng: -73.9755,
    ok: true,
    bounds: { north: 40.7688, south: 40.7670, west: -73.9791, east: -73.9719 },
  },
  {
    id: 'museum',
    name: 'Museum of Arts & Design',
    type: 'museum',
    lat: 40.7679,
    lng: -73.9819,
    ok: true,
    bounds: { north: 40.7682, south: 40.7676, west: -73.9824, east: -73.9814 },
  },
  {
    id: 'plaza',
    name: 'Lincoln Center',
    type: 'plaza',
    lat: 40.7725,
    lng: -73.9836,
    ok: true,
    bounds: { north: 40.7736, south: 40.7714, west: -73.9848, east: -73.9824 },
  },
  {
    id: 'cafe',
    name: 'Corner Café',
    type: 'café',
    lat: 40.7706,
    lng: -73.9853,
    ok: true,
    bounds: { north: 40.7709, south: 40.7703, west: -73.9857, east: -73.9849 },
  },
  {
    id: 'bar',
    name: 'Rooftop Bar',
    type: 'bar',
    lat: 40.7695,
    lng: -73.9870,
    ok: true,
    bounds: { north: 40.7698, south: 40.7692, west: -73.9874, east: -73.9866 },
  },
  {
    id: 'res-tower',
    name: 'Residential Tower',
    type: 'residential',
    lat: 40.7712,
    lng: -73.9886,
    ok: false,
    bounds: { north: 40.7715, south: 40.7709, west: -73.9890, east: -73.9882 },
  },
  {
    id: 'res-apts',
    name: 'The Apartments',
    type: 'residential',
    lat: 40.7661,
    lng: -73.9807,
    ok: false,
    bounds: { north: 40.7664, south: 40.7658, west: -73.9811, east: -73.9803 },
  },
];
