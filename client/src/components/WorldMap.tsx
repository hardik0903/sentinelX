// client/src/components/WorldMap.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleMap,
  useLoadScript,
  Marker,
  Circle,
  InfoWindow
} from '@react-google-maps/api';

type Loc = { name: string; count: number; lat?: number; lng?: number };

type Props = {
  locations: Loc[];               // expects name + count, optionally lat/lng
  highlight?: string | null;
  onCountryClick?: (countryName: string) => void;
  showHeatmap?: boolean;
};

const containerStyle = { width: '100%', height: '100%' };

const darkMapStyle: any[] = [
  { elementType: 'geometry', stylers: [{ color: '#0b0f12' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9ca5b3' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0b0f12' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', stylers: [{ color: '#071422' }] }
];

const defaultOptions: any = {
  disableDefaultUI: false,
  mapTypeControl: false,
  streetViewControl: false,
  fullscreenControl: true,
  styles: darkMapStyle,
  gestureHandling: 'greedy'
};

function radiusFromCount(count: number, maxCount: number) {
  const min = 30000;
  const max = 700000;
  const frac = Math.min(1, count / Math.max(1, maxCount));
  return Math.round(min + (max - min) * Math.pow(frac, 0.9));
}

/* Mercator projection utility for SVG fallback */
function projectMercator(lat: number, lon: number, width: number, height: number) {
  // clamp latitude to Mercator limits
  const maxLat = 85.05112878;
  const latClamped = Math.max(Math.min(maxLat, lat), -maxLat);
  const x = (lon + 180) / 360 * width;
  const phi = latClamped * Math.PI / 180;
  const y = (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2 * height;
  return { x, y };
}

/* ====== Stable constants (do NOT recreate inside component) ====== */
const LIBRARIES: string[] = ['visualization'];

export default function WorldMap({
  locations,
  highlight,
  onCountryClick,
  showHeatmap = false
}: Props) {
  const googleKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';

  // Call hook unconditionally (hooks must be called in the same order).
  // If googleKey is empty the hook won't be able to load maps; we fall back to SVG renderer.
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: googleKey || '',
    libraries: LIBRARIES as any,
  });

  const mapRef = useRef<any | null>(null);
  const [active, setActive] = useState<Loc | null>(null);

  // mappedLocations are those with lat/lng present
  const mappedLocations = useMemo(() => {
    return locations
      .map(l => ({ ...l }))
      .filter(l => typeof l.lat === 'number' && typeof l.lng === 'number');
  }, [locations]);

  const maxCount = useMemo(() => Math.max(1, ...locations.map(l => l.count)), [locations]);

  useEffect(() => {
    if (!mapRef.current || mappedLocations.length === 0) return;
    const G = (typeof window !== 'undefined' && (window as any).google) ? (window as any).google : undefined;
    try {
      const BoundsCls = G?.maps?.LatLngBounds;
      const bounds: any = BoundsCls ? new BoundsCls() : { extend: () => {} };
      mappedLocations.forEach(loc => bounds.extend({ lat: loc.lat as number, lng: loc.lng as number }));
      if (mapRef.current.fitBounds) {
        try { mapRef.current.fitBounds(bounds, { top: 80, bottom: 80, left: 80, right: 80 } as any); } catch { try { mapRef.current.fitBounds(bounds); } catch {} }
      }
    } catch {
      // ignore bounding errors
    }
  }, [mappedLocations]);

  const onLoad = useCallback((map: any) => {
    mapRef.current = map;
    if (mappedLocations.length) {
      try {
        const G = (typeof window !== 'undefined' && (window as any).google) ? (window as any).google : undefined;
        const BoundsCls = G?.maps?.LatLngBounds;
        const bounds: any = BoundsCls ? new BoundsCls() : { extend: () => {} };
        mappedLocations.forEach(loc => bounds.extend({ lat: loc.lat as number, lng: loc.lng as number }));
        try { map.fitBounds(bounds, { top: 80, bottom: 80, left: 80, right: 80 } as any); } catch { try { map.fitBounds(bounds); } catch {} }
      } catch { /* ignore */ }
    } else {
      map.setCenter({ lat: 20, lng: 0 });
      map.setZoom(2);
    }
  }, [mappedLocations]);

  const onUnmount = useCallback(() => { mapRef.current = null; }, []);

  if (loadError) {
    console.warn('Google Maps load error:', loadError);
  }

  const canUseGoogle = Boolean(googleKey) && isLoaded && !loadError;

  if (canUseGoogle) {
    const G = (typeof window !== 'undefined' && (window as any).google) ? (window as any).google : undefined;
    const bounceAnim = G?.maps?.Animation?.BOUNCE ?? undefined;

    return (
      <div className="w-full h-full rounded-lg overflow-hidden relative">
        <GoogleMap
          mapContainerStyle={containerStyle}
          onLoad={onLoad}
          onUnmount={onUnmount}
          options={defaultOptions}
          center={mappedLocations.length ? { lat: mappedLocations[0].lat as number, lng: mappedLocations[0].lng as number } : { lat: 20, lng: 0 }}
          zoom={2}
        >
          {mappedLocations.map(loc => {
            const position = { lat: loc.lat as number, lng: loc.lng as number };
            const size = radiusFromCount(loc.count, maxCount);
            const isHighlighted = Boolean(highlight && highlight === loc.name);

            return (
              <React.Fragment key={loc.name}>
                <Marker
                  position={position}
                  onClick={() => { setActive(loc); onCountryClick?.(loc.name); }}
                  animation={isHighlighted && bounceAnim ? bounceAnim : undefined}
                  label={{ text: String(loc.count), color: '#0a0a0a', fontWeight: '600' }}
                  icon={{
                    path: (G?.maps?.SymbolPath ?? {}).CIRCLE || undefined,
                    fillOpacity: 1,
                    fillColor: isHighlighted ? '#ef4444' : '#f97316',
                    strokeColor: 'rgba(0,0,0,0.15)',
                    strokeWeight: 1,
                    scale: Math.max(6, 6 + Math.log(Math.max(1, loc.count)) * 4)
                  } as any}
                />
                <Circle
                  center={position}
                  radius={size}
                  options={{
                    strokeColor: isHighlighted ? '#ef4444' : '#f97316',
                    strokeOpacity: 0.28,
                    strokeWeight: 1,
                    fillColor: isHighlighted ? '#ef4444' : '#f97316',
                    fillOpacity: 0.10,
                    clickable: false,
                    zIndex: isHighlighted ? 200 : 50
                  }}
                />
              </React.Fragment>
            );
          })}

          {active && active.lat != null && active.lng != null && (
            <InfoWindow position={{ lat: active.lat as number, lng: active.lng as number }} onCloseClick={() => setActive(null)}>
              <div className="max-w-xs text-sm">
                <div className="font-semibold text-zinc-900">{active.name}</div>
                <div className="text-xs text-zinc-700 mt-1">{active.count} posts</div>
                <div className="mt-2 text-xs text-zinc-600">Open the country panel for details and posts.</div>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
    );
  }

  // --- SVG fallback map (lightweight) ---
  const svgWidth = 1200;
  const svgHeight = 600;
  const plotted = mappedLocations.length ? mappedLocations : locations.map(l => ({ ...l })); // handle missing coords

  return (
    <div className="w-full h-full rounded-lg overflow-hidden relative bg-gradient-to-br from-zinc-900/60 to-zinc-900/40 border border-zinc-700">
      {/* top overlay notice if Google key missing or load failed */}
      <div className="absolute top-3 left-3 z-10 p-2 rounded-md bg-zinc-900/60 border border-zinc-700 text-xs text-zinc-300">
        {!googleKey ? 'Google Maps not configured — using fallback map' : (loadError ? 'Google Maps failed to load — using fallback map' : 'Map: fallback renderer')}
      </div>

      <div className="w-full h-full flex items-center justify-center p-4">
        <div style={{ width: '100%', height: '100%', maxHeight: '100%', position: 'relative' }}>
          <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} preserveAspectRatio="xMidYMid meet" className="w-full h-full rounded">
            <rect x="0" y="0" width={svgWidth} height={svgHeight} fill="#071422" rx="8" ry="8" />
            {[...Array(6)].map((_, i) => (
              <line key={i} x1={(i + 1) * (svgWidth / 7)} y1={0} x2={(i + 1) * (svgWidth / 7)} y2={svgHeight} stroke="#0f1b25" strokeWidth={0.8} />
            ))}
            {[...Array(4)].map((_, i) => (
              <line key={i} x1={0} y1={(i + 1) * (svgHeight / 5)} x2={svgWidth} y2={(i + 1) * (svgHeight / 5)} stroke="#0f1b25" strokeWidth={0.8} />
            ))}

            {plotted.map((loc, idx) => {
              const lat = typeof loc.lat === 'number' ? loc.lat : 0;
              const lon = typeof loc.lng === 'number' ? loc.lng : 0;
              const p = projectMercator(lat, lon, svgWidth, svgHeight);
              const isHighlighted = Boolean(highlight && highlight === loc.name);
              const r = Math.max(4, 4 + Math.log(Math.max(1, loc.count)) * 2);
              return (
                <g key={idx} transform={`translate(${p.x}, ${p.y})`} onClick={() => { setActive(loc); onCountryClick?.(loc.name); }} style={{ cursor: 'pointer' }}>
                  <circle r={r + (isHighlighted ? 3 : 0)} fill={isHighlighted ? '#ff6b6b' : '#f59e0b'} opacity={0.95} stroke="rgba(0,0,0,0.25)" strokeWidth={1} />
                  <text x={r + 6} y={4} fontSize={12} fill="#cbd5e1" style={{ fontWeight: 700 }}>{loc.name}</text>
                </g>
              );
            })}

            <g transform={`translate(${svgWidth - 220}, 12)`}>
              <rect x={0} y={0} width={210} height={56} rx={8} fill="rgba(11,15,18,0.6)" stroke="rgba(148,163,184,0.06)" />
              <text x={12} y={18} fill="#e6edf3" fontSize={13} fontWeight={700}>Top locations</text>
              <text x={12} y={36} fill="#9aa8b6" fontSize={11}>{plotted.slice(0, 4).map(p => `${p.name} (${p.count})`).join(' • ')}</text>
            </g>
          </svg>

          {active && active.lat != null && active.lng != null && (
            <div className="absolute z-20 p-3 rounded-md bg-zinc-900/85 border border-zinc-700 text-sm text-zinc-200" style={{ left: '50%', top: '8%', transform: 'translateX(-50%)' }}>
              <div className="font-semibold text-white">{active.name}</div>
              <div className="text-xs text-zinc-400">{active.count} posts</div>
              <div className="mt-1 text-xs text-zinc-400">Open the country panel for details.</div>
              <div className="mt-2 flex justify-end">
                <button className="px-2 py-1 rounded bg-rose-600/20 text-rose-300 text-xs" onClick={() => setActive(null)}>Close</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
