import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { Feature, FeatureCollection } from 'geojson';
import 'leaflet/dist/leaflet.css';
import '../ui/tokens.css';

import buildingsUrl from '../data/buildings.geojson?url';
import { VENUES } from '../data/venues';
import type { Venue } from '../data/venues';
import type { Agent, Pulse } from '../sim/agents';
import { detect } from '../sim/proximity';
import type { Link, SimStats } from '../sim/proximity';

import { USE_WS, WS_URL } from '../providers/config';
import type { DataProvider } from '../providers/types';
import { MockProvider } from '../providers/MockProvider';
import { WsProvider } from '../providers/WsProvider';

import Stats from '../ui/Stats';
import Toast from '../ui/Toast';

const SPAWN_N = 20;
const RANGE_M = 70;
const MATCH_P = 0.2;

interface Props {
  onEnterVenue?: (venue: Venue) => void;
  agentsRef:   { current: Agent[] };
  pulsesRef:   { current: Pulse[] };
  pairsRef:    { current: Map<number, { ev: boolean; matched: boolean }> };
  simStatsRef: { current: SimStats };
}

interface StatsDisplay {
  people: number;
  inRange: number;
  matches: number;
  matchRate: string;
}

function buildingStyle(tier: string): L.PathOptions {
  if (tier === 'allowed') {
    return { color: '#ffd29a', weight: 1.5, opacity: 0.7, fillColor: '#ffd29a', fillOpacity: 0.06 };
  }
  if (tier === 'residential') {
    return { color: '#7a4a55', weight: 1, opacity: 0.4, fillColor: '#7a4a55', fillOpacity: 0.04 };
  }
  return { color: '#5b566e', weight: 0.5, opacity: 0.2, fillColor: 'transparent', fillOpacity: 0 };
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  map: L.Map,
  agents: Agent[],
  links: Link[],
  mlinks: Link[],
  pulses: Pulse[],
  Wc: number,
  Hc: number,
): void {
  ctx.clearRect(0, 0, Wc, Hc);
  ctx.lineCap = 'round';

  for (const lnk of links) {
    ctx.strokeStyle = `rgba(255,170,108,${(0.08 + lnk.t * 0.4).toFixed(3)})`;
    ctx.lineWidth = 0.4 + lnk.t * 1.1;
    ctx.beginPath();
    ctx.moveTo(lnk.ai.sx, lnk.ai.sy);
    ctx.lineTo(lnk.aj.sx, lnk.aj.sy);
    ctx.stroke();
  }

  for (const lnk of mlinks) {
    ctx.strokeStyle = `rgba(255,206,138,${(0.3 + lnk.t * 0.55).toFixed(3)})`;
    ctx.lineWidth = 0.8 + lnk.t * 1.8;
    ctx.beginPath();
    ctx.moveTo(lnk.ai.sx, lnk.ai.sy);
    ctx.lineTo(lnk.aj.sx, lnk.aj.sy);
    ctx.stroke();
  }

  for (let k = pulses.length - 1; k >= 0; k--) {
    const p = pulses[k]!;
    p.age++;
    const span = p.big ? 52 : 38;
    const t = p.age / span;
    if (t >= 1) { pulses.splice(k, 1); continue; }
    const pt = map.latLngToContainerPoint([p.lat, p.lng]);
    ctx.strokeStyle = `rgba(255,210,154,${((1 - t) * (p.big ? 0.8 : 0.45)).toFixed(3)})`;
    ctx.lineWidth = p.big ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 6 + t * (p.big ? 40 : 26), 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const a of agents) {
    ctx.fillStyle = 'rgba(239,233,221,0.14)';
    ctx.beginPath(); ctx.arc(a.sx, a.sy, 5.5, 0, Math.PI * 2); ctx.fill();
    if (a.warm > 0) {
      ctx.fillStyle = `rgba(255,200,140,${(a.warm * 0.7).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(a.sx, a.sy, 4.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#efe9dd';
    ctx.beginPath(); ctx.arc(a.sx, a.sy, 1.9, 0, Math.PI * 2); ctx.fill();
  }
}

export default function MapView({ onEnterVenue, agentsRef, pulsesRef, pairsRef, simStatsRef }: Props) {
  const wrapRef   = useRef<HTMLDivElement>(null);
  const mapRef    = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const onEnterVenueRef = useRef(onEnterVenue);
  useEffect(() => { onEnterVenueRef.current = onEnterVenue; }, [onEnterVenue]);

  const [toast, setToast] = useState({ html: '', visible: false });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [beckon, setBeckon] = useState(false);
  const beckonTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [stats, setStats] = useState<StatsDisplay>({
    people: 0, inRange: 0, matches: 0, matchRate: '—',
  });

  function showToast(html: string) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ html, visible: true });
    toastTimerRef.current = setTimeout(
      () => setToast(t => ({ ...t, visible: false })),
      4800,
    );
  }

  function triggerBeckon() {
    setBeckon(true);
    if (beckonTimerRef.current) clearTimeout(beckonTimerRef.current);
    beckonTimerRef.current = setTimeout(() => setBeckon(false), 2800);
  }

  function clearSim() {
    agentsRef.current   = [];
    pulsesRef.current   = [];
    pairsRef.current.clear();
    simStatsRef.current = { encounters: 0, matches: 0 };
  }

  useEffect(() => {
    if (!mapRef.current || !canvasRef.current || !wrapRef.current) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const provider: DataProvider = USE_WS ? new WsProvider(WS_URL) : new MockProvider();
    if (provider.onPositions !== undefined) {
      provider.onPositions = (clients) => {
        console.log('[WsProvider] received', clients.length, 'clients');
      };
    }

    const venueById = new Map(VENUES.map(v => [v.id, v]));

    const map = L.map(mapRef.current, {
      zoomAnimation: false,
      markerZoomAnimation: false,
      minZoom: 13,
      maxZoom: 18,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', {
      subdomains: 'abcd',
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    }).addTo(map);

    map.fitBounds(
      L.latLngBounds(VENUES.map(v => [v.lat, v.lng] as [number, number])),
      { padding: [90, 90] },
    );

    function handleVenueClick(v: Venue) {
      if (v.ok) {
        if (onEnterVenueRef.current) {
          onEnterVenueRef.current(v);
        } else {
          agentsRef.current.push(...provider.spawn(v, SPAWN_N, pulsesRef.current));
          map.panTo([v.lat, v.lng], { animate: true, duration: 0.4 });
        }
      } else {
        showToast('<b>Homes are off-limits.</b> Radius only connects people in public third places. Gather a crowd at a park, café, mall, or plaza instead.');
        triggerBeckon();
      }
    }

    fetch(buildingsUrl)
      .then(r => r.json())
      .then((geojson: FeatureCollection) => {
        L.geoJSON(geojson, {
          style: (feature?: Feature) => {
            const tier = (feature?.properties?.['tier'] as string | undefined) ?? 'other';
            return buildingStyle(tier);
          },
          onEachFeature: (feature: Feature, layer: L.Layer) => {
            const props   = feature.properties ?? {};
            const tier    = (props['tier']    as string | null) ?? 'other';
            const venueId = (props['venueId'] as string | null) ?? null;
            const path    = layer as L.Path;
            const base    = buildingStyle(tier);

            if (tier === 'allowed' || tier === 'residential') {
              path.on({
                mouseover() { path.setStyle({ fillOpacity: 0.18, weight: 2 }); },
                mouseout()  { path.setStyle(base); },
                click() {
                  if (tier === 'allowed' && venueId) {
                    const v = venueById.get(venueId);
                    if (v) handleVenueClick(v);
                  } else {
                    showToast('<b>Homes are off-limits.</b> Radius only connects people in public third places. Gather a crowd at a park, café, mall, or plaza instead.');
                    triggerBeckon();
                  }
                },
              });
            } else {
              path.on('click', () => {
                showToast('<b>Private space.</b> This building is not a public third place. Gather at a café, park, mall, plaza, museum, or bar instead.');
                triggerBeckon();
              });
            }
          },
        }).addTo(map);
      });

    VENUES.forEach(v => {
      L.marker([v.lat, v.lng], {
        icon: L.divIcon({
          className: 'vwrap',
          html: `<div class="vdot ${v.ok ? 'ok' : 'no'}"></div>`,
          iconSize: [12, 12],
          iconAnchor: [6, 6],
        }),
        keyboard: true,
        title: v.name,
      })
        .addTo(map)
        .bindTooltip(
          `<span class="vn">${v.name}</span><span class="vt">${v.type}</span>`,
          { permanent: true, direction: 'right', offset: [8, 0], className: `vtip${v.ok ? '' : ' no'}`, interactive: false },
        )
        .on('click', () => handleVenueClick(v));
    });

    const canvas = canvasRef.current!;
    const wrap   = wrapRef.current!;
    const ctx    = canvas.getContext('2d')!;
    let Wc = 0, Hc = 0;

    function sizeCanvas() {
      const r   = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width  = Math.round(r.width  * dpr);
      canvas.height = Math.round(r.height * dpr);
      canvas.style.width  = `${r.width}px`;
      canvas.style.height = `${r.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      Wc = r.width; Hc = r.height;
    }

    const onResize = () => { map.invalidateSize(); sizeCanvas(); };
    window.addEventListener('resize', onResize);
    map.on('resize', sizeCanvas);

    let rafId = 0;
    let frame = 0;

    function loop() {
      provider.tick(agentsRef.current, reduce);
      const { links, mlinks, nearCount } = detect(
        agentsRef.current,
        pairsRef.current,
        pulsesRef.current,
        map,
        RANGE_M,
        MATCH_P,
        simStatsRef.current,
      );
      drawFrame(ctx, map, agentsRef.current, links, mlinks, pulsesRef.current, Wc, Hc);

      if (++frame % 30 === 0) {
        const { encounters, matches } = simStatsRef.current;
        setStats({
          people:    agentsRef.current.length,
          inRange:   nearCount,
          matches,
          matchRate: encounters > 0 ? `${Math.round((matches / encounters) * 100)}%` : '—',
        });
      }

      rafId = requestAnimationFrame(loop);
    }

    map.whenReady(() => {
      sizeCanvas();
      loop();
    });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      map.remove();
      provider.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={wrapRef}
      className={beckon ? 'beckon' : ''}
      style={{ position: 'fixed', inset: 0 }}
    >
      <div ref={mapRef} style={{ position: 'absolute', inset: 0, zIndex: 0 }} />
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, zIndex: 1, pointerEvents: 'none' }}
      />

      <div className="hud">
        <div className="mark">
          <div className="eyebrow">
            <span className="pulsedot" />
            live · proximity engine
          </div>
          <h1 className="hud-title">people, in real places</h1>
          <p className="sub">
            tap a venue to open it. a connection forms when two people come within range;
            some become matches. homes stay private.
          </p>
        </div>
        <div className="strip">
          <Stats
            people={stats.people}
            inRange={stats.inRange}
            matches={stats.matches}
            matchRate={stats.matchRate}
          />
          <button className="btn" type="button" onClick={clearSim}>clear</button>
        </div>
      </div>

      <Toast html={toast.html} visible={toast.visible} />
    </div>
  );
}
