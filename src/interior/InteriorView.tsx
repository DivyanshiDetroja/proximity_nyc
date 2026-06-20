import { useEffect, useRef, useState } from 'react';
import type { Venue, VenueType } from '../data/venues';
import type { Agent } from '../sim/agents';
import Controls from '../ui/Controls';
import '../ui/tokens.css';

interface Props {
  venue: Venue;
  // Shared across views — agents persist when navigating back to the map.
  agentsRef: { current: Agent[] };
  pairsRef:  { current: Map<number, { ev: boolean; matched: boolean }> };
  onBack: () => void;
}

// Interior agents live in canvas pixel space.
interface IAgent {
  x: number; y: number;
  vx: number; vy: number;
  near: boolean; warm: number;
}

interface IPulse { x: number; y: number; age: number; big: boolean; }
interface ILink { ai: IAgent; aj: IAgent; t: number; }

interface Zone {
  shape: 'rect' | 'ellipse';
  cx: number; cy: number;
  rw: number; rh: number;
  label?: string;
}

const INIT_PROB  = 20;
const INIT_NUM   = 22;
const INIT_RANGE = 70;
const DAMPING    = 0.92;
const MAX_SPD    = 2.2;
const HEADER_H   = 130;
const STRIP_H    = 88;
const PAD        = 44;

function getZones(type: VenueType, fw: number, fh: number): Zone[] {
  const hw = fw / 2, hh = fh / 2;
  switch (type) {
    case 'mall': return [
      { shape: 'rect', cx: -hw * 0.52, cy: -hh * 0.33, rw: hw * 0.18, rh: hh * 0.20 },
      { shape: 'rect', cx: -hw * 0.08, cy: -hh * 0.33, rw: hw * 0.18, rh: hh * 0.20 },
      { shape: 'rect', cx:  hw * 0.36, cy: -hh * 0.33, rw: hw * 0.18, rh: hh * 0.20 },
      { shape: 'rect', cx: -hw * 0.52, cy:  hh * 0.14, rw: hw * 0.18, rh: hh * 0.20 },
      { shape: 'rect', cx: -hw * 0.08, cy:  hh * 0.14, rw: hw * 0.18, rh: hh * 0.20 },
      { shape: 'rect', cx:  hw * 0.36, cy:  hh * 0.14, rw: hw * 0.18, rh: hh * 0.20 },
    ];
    case 'park': return [
      { shape: 'ellipse', cx: -hw * 0.38, cy: -hh * 0.22, rw: hw * 0.24, rh: hh * 0.28 },
      { shape: 'ellipse', cx:  hw * 0.28, cy: -hh * 0.12, rw: hw * 0.22, rh: hh * 0.26 },
      { shape: 'ellipse', cx: -hw * 0.06, cy:  hh * 0.26, rw: hw * 0.18, rh: hh * 0.20 },
      { shape: 'rect',    cx: 0,          cy: 0,           rw: hw * 0.46, rh: hh * 0.04, label: 'path' },
    ];
    case 'café': return [
      { shape: 'ellipse', cx: -hw * 0.44, cy: -hh * 0.28, rw: hw * 0.09, rh: hh * 0.09 },
      { shape: 'ellipse', cx: -hw * 0.14, cy: -hh * 0.28, rw: hw * 0.09, rh: hh * 0.09 },
      { shape: 'ellipse', cx:  hw * 0.16, cy: -hh * 0.28, rw: hw * 0.09, rh: hh * 0.09 },
      { shape: 'ellipse', cx: -hw * 0.44, cy:  hh * 0.12, rw: hw * 0.09, rh: hh * 0.09 },
      { shape: 'ellipse', cx: -hw * 0.14, cy:  hh * 0.12, rw: hw * 0.09, rh: hh * 0.09 },
      { shape: 'ellipse', cx:  hw * 0.16, cy:  hh * 0.12, rw: hw * 0.09, rh: hh * 0.09 },
      { shape: 'rect',    cx:  hw * 0.55, cy: 0,           rw: hw * 0.11, rh: hh * 0.50, label: 'counter' },
    ];
    case 'museum': return [
      { shape: 'rect', cx: -hw * 0.40, cy: -hh * 0.27, rw: hw * 0.32, rh: hh * 0.25, label: 'gallery A' },
      { shape: 'rect', cx:  hw * 0.30, cy: -hh * 0.27, rw: hw * 0.32, rh: hh * 0.25, label: 'gallery B' },
      { shape: 'rect', cx: -hw * 0.05, cy:  hh * 0.19, rw: hw * 0.36, rh: hh * 0.25, label: 'gallery C' },
    ];
    case 'plaza': return [
      { shape: 'ellipse', cx: 0, cy: 0, rw: hw * 0.20, rh: hw * 0.20 },
      { shape: 'rect',    cx: 0, cy: 0, rw: hw * 0.48, rh: hh * 0.04, label: 'path' },
      { shape: 'rect',    cx: 0, cy: 0, rw: hw * 0.04, rh: hh * 0.48, label: 'path' },
    ];
    case 'bar': return [
      { shape: 'rect', cx:  0,         cy: -hh * 0.30, rw: hw * 0.54, rh: hh * 0.09, label: 'bar' },
      { shape: 'rect', cx: -hw * 0.48, cy:  hh * 0.18, rw: hw * 0.16, rh: hh * 0.23, label: 'booth' },
      { shape: 'rect', cx: -hw * 0.18, cy:  hh * 0.18, rw: hw * 0.16, rh: hh * 0.23, label: 'booth' },
      { shape: 'rect', cx:  hw * 0.12, cy:  hh * 0.18, rw: hw * 0.16, rh: hh * 0.23, label: 'booth' },
      { shape: 'rect', cx:  hw * 0.42, cy:  hh * 0.18, rw: hw * 0.16, rh: hh * 0.23, label: 'booth' },
    ];
    default: return [{ shape: 'rect', cx: 0, cy: 0, rw: hw * 0.55, rh: hh * 0.55 }];
  }
}

function rrect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y,     x + w, y + r,     r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h,     x, y + h - r,     r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y,         x + r, y,          r);
  ctx.closePath();
}

export default function InteriorView({ venue, agentsRef, pairsRef, onBack }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [ds, setDs] = useState({ people: 0, live: 0, matches: 0 });

  const [prob,  setProb]  = useState(INIT_PROB);
  const [num,   setNum]   = useState(INIT_NUM);
  const [range, setRange] = useState(INIT_RANGE);

  const configRef = useRef({ prob: INIT_PROB / 100, num: INIT_NUM, range: INIT_RANGE });
  useEffect(() => {
    configRef.current = { prob: prob / 100, num, range };
  }, [prob, num, range]);

  // Local pixel-space sim state. On exit these are converted back to
  // lat/lng agents and written into the shared agentsRef.
  const localAgentsRef = useRef<IAgent[]>([]);
  const localPulsesRef = useRef<IPulse[]>([]);
  const localPairsRef  = useRef<Map<number, { ev: boolean; matched: boolean }>>(new Map());
  const matchRef       = useRef(0);
  const floorRef       = useRef({ x: PAD, y: HEADER_H, w: 0, h: 0 });

  useEffect(() => { localPairsRef.current.clear(); }, [range]);

  function spawnMore() {
    const { x, y, w, h } = floorRef.current;
    const n = configRef.current.num;
    for (let i = 0; i < n; i++) {
      localAgentsRef.current.push({
        x: x + 20 + Math.random() * (w - 40),
        y: y + 20 + Math.random() * (h - 40),
        vx: (Math.random() - 0.5) * 1.0,
        vy: (Math.random() - 0.5) * 1.0,
        near: false, warm: 0,
      });
    }
  }

  function clearSim() {
    localAgentsRef.current = [];
    localPulsesRef.current = [];
    localPairsRef.current.clear();
    matchRef.current = 0;
    // Immediately remove venue agents from shared ref so the map clears too.
    agentsRef.current = agentsRef.current.filter(a => a.venueId !== venue.id);
  }

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bounds = venue.bounds;

    let W = 0, H = 0;
    let zones: Zone[] = [];

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width  = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width  = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      floorRef.current = { x: PAD, y: HEADER_H, w: W - PAD * 2, h: H - HEADER_H - STRIP_H };
      zones = getZones(venue.type, floorRef.current.w, floorRef.current.h);
    }
    resize();
    window.addEventListener('resize', resize);

    // Convert existing shared agents for this venue into interior pixel agents.
    // Preserves positions and warm state; resets velocity to restart Brownian motion.
    {
      const { x: fx, y: fy, w: fw, h: fh } = floorRef.current;
      const existing = agentsRef.current.filter(a => a.venueId === venue.id);
      localAgentsRef.current = existing.map(a => ({
        x: fx + ((a.lng - bounds.west)  / (bounds.east  - bounds.west))  * fw,
        y: fy + ((bounds.north - a.lat) / (bounds.north - bounds.south)) * fh,
        vx: 0, vy: 0, near: false, warm: a.warm,
      }));
    }

    let frame = 0;
    let rafId = 0;

    function stepAgents() {
      const { x: fx, y: fy, w: fw, h: fh } = floorRef.current;
      const minX = fx + 10, maxX = fx + fw - 10;
      const minY = fy + 10, maxY = fy + fh - 10;
      for (const a of localAgentsRef.current) {
        if (!reduce) {
          a.vx += (Math.random() - 0.5) * 0.35;
          a.vy += (Math.random() - 0.5) * 0.35;
        }
        if (a.x < minX) a.vx += (minX - a.x) * 0.18;
        if (a.x > maxX) a.vx += (maxX - a.x) * 0.18;
        if (a.y < minY) a.vy += (minY - a.y) * 0.18;
        if (a.y > maxY) a.vy += (maxY - a.y) * 0.18;
        const sp = Math.hypot(a.vx, a.vy);
        if (sp > MAX_SPD) { a.vx *= MAX_SPD / sp; a.vy *= MAX_SPD / sp; }
        a.vx *= DAMPING; a.vy *= DAMPING;
        a.x += a.vx; a.y += a.vy;
        if (a.warm > 0) { a.warm -= 0.012; if (a.warm < 0) a.warm = 0; }
      }
    }

    function detectPairs() {
      const agents = localAgentsRef.current;
      const rangePx = configRef.current.range;
      const matchProb = configRef.current.prob;
      for (const a of agents) a.near = false;
      const r2 = rangePx * rangePx;
      const links: ILink[] = [];
      const mlinks: ILink[] = [];
      for (let i = 0; i < agents.length; i++) {
        for (let j = i + 1; j < agents.length; j++) {
          const ai = agents[i]!, aj = agents[j]!;
          const dx = ai.x - aj.x, dy = ai.y - aj.y;
          const dd = dx * dx + dy * dy;
          const key = i * 8192 + j;
          if (dd < r2) {
            const t = 1 - Math.sqrt(dd) / rangePx;
            if (!localPairsRef.current.has(key)) {
              const matched = Math.random() < matchProb;
              localPairsRef.current.set(key, { ev: true, matched });
              if (matched) {
                matchRef.current++;
                localPulsesRef.current.push({ x: (ai.x + aj.x) / 2, y: (ai.y + aj.y) / 2, age: 0, big: true });
                ai.warm = 1; aj.warm = 1;
              } else {
                localPulsesRef.current.push({ x: (ai.x + aj.x) / 2, y: (ai.y + aj.y) / 2, age: 0, big: false });
              }
            }
            const pr = localPairsRef.current.get(key);
            if (pr?.matched) mlinks.push({ ai, aj, t });
            else links.push({ ai, aj, t });
            ai.near = true; aj.near = true;
          } else if (localPairsRef.current.has(key) && dd > r2 * 1.69) {
            localPairsRef.current.delete(key);
          }
        }
      }
      let near = 0;
      for (const a of agents) if (a.near) near++;
      return { links, mlinks, near };
    }

    function drawFrame(links: ILink[], mlinks: ILink[]) {
      const { x: fx, y: fy, w: fw, h: fh } = floorRef.current;
      ctx.clearRect(0, 0, W, H);

      rrect(ctx, fx, fy, fw, fh, 16);
      ctx.fillStyle = 'rgba(255,210,154,0.02)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,154,0.10)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const ox = fx + fw / 2, oy = fy + fh / 2;
      for (const z of zones) {
        const cx = ox + z.cx, cy = oy + z.cy;
        const isPath = z.label === 'path';
        ctx.fillStyle   = isPath ? 'rgba(255,210,154,0.02)' : 'rgba(255,210,154,0.05)';
        ctx.strokeStyle = 'rgba(255,210,154,0.12)';
        ctx.lineWidth = 1;
        if (z.shape === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(cx, cy, z.rw, z.rh, 0, 0, Math.PI * 2);
        } else {
          rrect(ctx, cx - z.rw, cy - z.rh, z.rw * 2, z.rh * 2, 6);
        }
        ctx.fill();
        ctx.stroke();
        if (z.label && !isPath) {
          ctx.fillStyle = 'rgba(255,210,154,0.18)';
          ctx.font = '9px Space Mono, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(z.label.toUpperCase(), cx, cy);
        }
      }

      ctx.lineCap = 'round';
      for (const lnk of links) {
        ctx.strokeStyle = `rgba(255,170,108,${(0.08 + lnk.t * 0.45).toFixed(3)})`;
        ctx.lineWidth = 0.5 + lnk.t * 1.2;
        ctx.beginPath();
        ctx.moveTo(lnk.ai.x, lnk.ai.y); ctx.lineTo(lnk.aj.x, lnk.aj.y);
        ctx.stroke();
      }
      for (const lnk of mlinks) {
        ctx.strokeStyle = `rgba(255,206,138,${(0.3 + lnk.t * 0.58).toFixed(3)})`;
        ctx.lineWidth = 0.9 + lnk.t * 2.0;
        ctx.beginPath();
        ctx.moveTo(lnk.ai.x, lnk.ai.y); ctx.lineTo(lnk.aj.x, lnk.aj.y);
        ctx.stroke();
      }

      const pulses = localPulsesRef.current;
      for (let k = pulses.length - 1; k >= 0; k--) {
        const p = pulses[k]!;
        p.age++;
        const span = p.big ? 52 : 38;
        const t = p.age / span;
        if (t >= 1) { pulses.splice(k, 1); continue; }
        ctx.strokeStyle = `rgba(255,210,154,${((1 - t) * (p.big ? 0.8 : 0.45)).toFixed(3)})`;
        ctx.lineWidth = p.big ? 1.8 : 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6 + t * (p.big ? 40 : 26), 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const a of localAgentsRef.current) {
        ctx.fillStyle = 'rgba(239,233,221,0.14)';
        ctx.beginPath(); ctx.arc(a.x, a.y, 5.5, 0, Math.PI * 2); ctx.fill();
        if (a.warm > 0) {
          ctx.fillStyle = `rgba(255,200,140,${(a.warm * 0.7).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(a.x, a.y, 4.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#efe9dd';
        ctx.beginPath(); ctx.arc(a.x, a.y, 1.9, 0, Math.PI * 2); ctx.fill();
      }
    }

    function loop() {
      stepAgents();
      const { links, mlinks, near } = detectPairs();
      drawFrame(links, mlinks);
      if (++frame % 30 === 0) {
        setDs({ people: localAgentsRef.current.length, live: near, matches: matchRef.current });
      }
      rafId = requestAnimationFrame(loop);
    }
    loop();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);

      // Convert local pixel agents back to lat/lng and write into shared ref.
      // This makes them visible on the map when the user navigates back.
      const { x: fx, y: fy, w: fw, h: fh } = floorRef.current;
      const converted: Agent[] = localAgentsRef.current.map(ia => ({
        lat: bounds.north - ((ia.y - fy) / fh) * (bounds.north - bounds.south),
        lng: bounds.west  + ((ia.x - fx) / fw) * (bounds.east  - bounds.west),
        venueId: venue.id,
        bounds,
        hLat: venue.lat,
        hLng: venue.lng,
        vx: 0, vy: 0,
        near: false, warm: ia.warm,
        sx: 0, sy: 0, mx: 0, my: 0,
      }));
      agentsRef.current = [
        ...agentsRef.current.filter(a => a.venueId !== venue.id),
        ...converted,
      ];
      // Agent indices have changed — reset pair state so the map rebuilds cleanly.
      pairsRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venue]);

  const noMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <div
      style={{
        position: 'fixed', inset: 0,
        background: 'var(--bg)',
        opacity: visible || noMotion ? 1 : 0,
        transform: visible || noMotion ? 'scale(1)' : 'scale(0.97)',
        transition: noMotion ? undefined : 'opacity 0.32s ease, transform 0.32s ease',
      }}
    >
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0 }} />

      <div
        style={{
          position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10,
          padding: '24px 32px 28px',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          background: 'linear-gradient(to bottom, rgba(16,12,26,0.96) 68%, transparent)',
          pointerEvents: 'none',
        }}
      >
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>
            <span className="pulsedot" />
            inside · {venue.type}
          </div>
          <h1 className="hud-title" style={{ margin: '0 0 4px' }}>{venue.name}</h1>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 14, pointerEvents: 'auto' }}>
          <button className="btn" onClick={onBack}>← city map</button>
          <div className="stats">
            <div className="stat">
              <div className="k">inside</div>
              <div className="v">{ds.people}</div>
            </div>
            <div className="stat">
              <div className="k">in range</div>
              <div className="v">{ds.live}</div>
            </div>
            <div className="stat m">
              <div className="k">matches</div>
              <div className="v">{ds.matches}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="strip" style={{ zIndex: 10 }}>
        <Controls
          prob={prob}
          num={num}
          range={range}
          onProb={setProb}
          onNum={setNum}
          onRange={setRange}
          onClear={clearSim}
        />
        <button className="btn" type="button" onClick={spawnMore}>+ people</button>
      </div>
    </div>
  );
}
