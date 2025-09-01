// client/src/pages/Geolocation.tsx
import React, { useEffect, useMemo, useState } from 'react';
import type { Post } from '../types';
import WorldMap from '../components/WorldMap';
import countryCoords from '../utils/countryCoords';
import { Search, Loader2 } from 'lucide-react';

/* ---------- Types ---------- */
type CountryEntry = {
  name: string;
  count: number;
  keywords: string[];     // top keywords aggregated from posts
  posts: Post[];          // posts attached to this name
  proportion: number;     // fraction of overall (uses count, not posts length)
};

/* ---------- Helpers ---------- */

function normalizeLocationKey(raw?: string): string {
  if (!raw) return 'Unknown';
  const s = String(raw).trim();
  if (!s) return 'Unknown';
  const normalizedComma = s.replace(/\s*,\s*/g, ', ');
  return normalizedComma;
}

function resolveCoordsForName(name: string) {
  if (countryCoords[name]) return countryCoords[name];
  const n1 = name.replace(/\s*,\s*/g, ', ');
  if (countryCoords[n1]) return countryCoords[n1];
  const last = name.split(',').pop()?.trim();
  if (last && countryCoords[last]) return countryCoords[last];
  const capital = last ? last.charAt(0).toUpperCase() + last.slice(1) : undefined;
  if (capital && countryCoords[capital]) return countryCoords[capital];
  return countryCoords['Unknown'] ?? { lat: 0, lng: 0 };
}

/* ---------- UI components ---------- */

function CountryModal({ country, onClose }: { country: CountryEntry | null; onClose: () => void }) {
  if (!country) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative max-w-3xl w-full bg-zinc-900/95 border border-zinc-700 rounded-2xl p-6 shadow-2xl z-10 transform transition-all">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-2xl font-bold text-white">{country.name}</h3>
            <div className="text-sm text-zinc-400 mt-1">{country.count} posts · top keywords: {country.keywords.slice(0,6).join(', ') || '—'}</div>
          </div>
          <button onClick={onClose} className="text-sm text-zinc-400 hover:text-white">Close</button>
        </div>

        <div className="mt-4 space-y-3 max-h-[60vh] overflow-auto pr-2">
          {country.posts.map(p => {
            const ft = (p as any).flaggedtype ?? {};
            const topics = Array.isArray(ft.topicscovered) ? ft.topicscovered : [];
            return (
              <div key={p.tid} className="p-3 rounded-lg bg-zinc-800/30 border border-zinc-700">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-sky-300">{p.tusername || 'unknown'}</div>
                    <div className="text-xs text-zinc-400 mt-1">{p.impact?.description || ft.reasonflagged || ''}</div>
                    <div className="mt-2 text-sm text-zinc-200 whitespace-pre-wrap">{String(p.raw?.tdescription ?? p.raw?.tdesc ?? p.raw?.text ?? '')}</div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs text-zinc-300">Eng: {(p.engagement?.total ?? 0)}</div>
                    <div className="text-xs text-rose-400 mt-1">Hate score: {(ft.hatedScore ?? ft.flaggedscore ?? 0)}</div>
                  </div>
                </div>

                <div className="mt-3 flex gap-2 flex-wrap">
                  {topics.slice(0, 6).map((k: string) => (
                    <span key={k} className="text-xs px-2 py-1 rounded bg-sky-500/8 border border-sky-800/20 text-zinc-200">{k}</span>
                  ))}
                </div>
              </div>
            );
          })}

          {country.posts.length === 0 && <div className="text-zinc-400">No posts available for this location.</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------- Main component ---------- */

export default function Geolocation({ posts }: { posts: Post[] }) {
  const [search, setSearch] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<CountryEntry | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [metricsMap, setMetricsMap] = useState<Record<string, number> | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);

  // Build geoApi absolute URL (uses VITE_API_BASE fallback)
  const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? 'http://localhost:5001/api';
  const GEO_RAW = (import.meta.env.VITE_GEO_API as string | undefined) ?? '';
  const geoApi = (() => {
    try {
      const trimmed = (GEO_RAW || '').trim();
      if (!trimmed) {
        const host = API_BASE.replace(/\/api\/?$/, '');
        return `${host}/api/metrics/location`;
      }
      if (/^https?:\/\//i.test(trimmed)) return trimmed;
      if (trimmed.startsWith('/')) {
        const host = API_BASE.replace(/\/api\/?$/, '');
        return `${host}${trimmed}`;
      }
      return trimmed;
    } catch {
      return `${API_BASE.replace(/\/api\/?$/, '')}/api/metrics/location`;
    }
  })();

  useEffect(() => {
    let cancelled = false;
    async function loadMetrics() {
      if (!geoApi) return;
      setLoadingMetrics(true);
      try {
        const r = await fetch(geoApi, { method: 'GET', headers: { Accept: 'application/json' } });
        if (!r.ok) {
          throw new Error('geo api failed: ' + r.status + ' ' + r.statusText);
        }
        const data = await r.json();
        if (cancelled) return;
        if (data && typeof data === 'object') {
          const normalized: Record<string, number> = {};
          for (const k of Object.keys(data)) {
            try {
              const key = normalizeLocationKey(k);
              const v = Number((data as any)[k] ?? 0) || 0;
              normalized[key] = (normalized[key] || 0) + v;
            } catch (e) { /* ignore per-item parsing errors */ }
          }
          setMetricsMap(normalized);
        } else {
          setMetricsMap(null);
        }
      } catch (e: any) {
        console.warn('Failed to fetch geo metrics', e);
        setMetricsMap(null);
      } finally {
        if (!cancelled) setLoadingMetrics(false);
      }
    }
    loadMetrics();
    return () => { cancelled = true; };
  }, [geoApi]);

  // build country entries by merging posts + optional metrics map.
  const countriesSorted = useMemo<CountryEntry[]>(() => {
    // Map by normalized name
    const map: Record<string, { posts: Post[]; countFromMetrics: number; keywords: Record<string, number> }> = {};

    // seed from metricsMap (prefer authoritative counts from metrics API)
    if (metricsMap) {
      for (const rawName of Object.keys(metricsMap)) {
        const name = normalizeLocationKey(rawName);
        map[name] = { posts: [], countFromMetrics: Number(metricsMap[rawName] || 0), keywords: {} };
      }
    }

    // aggregate posts into map entries
    for (const p of posts ?? []) {
      const rawLocation = p.location ?? p.raw?.tlocation ?? p.raw?.location ?? 'Unknown';
      const normalized = normalizeLocationKey(rawLocation);
      const candidateKeys = [normalized];

      const last = normalized.split(',').pop()?.trim();
      if (last && last !== normalized) candidateKeys.push(last);

      let assignedKey = candidateKeys.find(k => map[k]) ?? normalized;

      if (!map[assignedKey]) map[assignedKey] = { posts: [], countFromMetrics: 0, keywords: {} };

      map[assignedKey].posts.push(p);

      // collect keywords/topics (defensive)
      const topics = (p as any).flaggedtype?.topicscovered ?? [];
      for (const t of topics ?? []) {
        const tk = String(t).trim();
        if (!tk) continue;
        map[assignedKey].keywords[tk] = (map[assignedKey].keywords[tk] || 0) + 1;
      }
    }

    // Build an intermediate array computing counts for each key,
    // then compute totalCount from those counts and use that for proportions.
    const intermediate = Object.keys(map).map(name => {
      const rec = map[name];
      const count = Math.max(rec.countFromMetrics || 0, rec.posts.length || 0);
      const keywords = Object.entries(rec.keywords).sort((a,b) => b[1] - a[1]).map(x => x[0]);
      return {
        name,
        count,
        keywords,
        posts: rec.posts
      };
    });

    const totalCount = Math.max(1, intermediate.reduce((sum, it) => sum + (it.count || 0), 0));

    const out: CountryEntry[] = intermediate.map(it => ({
      name: it.name,
      count: it.count,
      keywords: it.keywords,
      posts: it.posts,
      proportion: (it.count || 0) / totalCount
    }));

    // sort by count desc then name
    out.sort((a,b) => (b.count - a.count) || a.name.localeCompare(b.name));
    return out;
  }, [posts, metricsMap]);

  // filtered based on search
  const filteredCountries = useMemo(() => {
    const q = (search || '').trim().toLowerCase();
    if (!q) return countriesSorted;
    return countriesSorted.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.keywords.join(' ').toLowerCase().includes(q)
    );
  }, [countriesSorted, search]);

  // prepare map points with coords fallbacks
  const locationsWithCoords = useMemo(() => {
    return filteredCountries.map(c => {
      const coords = resolveCoordsForName(c.name) || { lat: 0, lng: 0 };
      return { name: c.name, count: c.count, lat: coords.lat, lng: coords.lng };
    }).filter(l => typeof l.lat === 'number' && typeof l.lng === 'number');
  }, [filteredCountries]);

  // UI: placeholder when empty
  const nothingAvailable = !loadingMetrics && (!posts || posts.length === 0) && (!metricsMap || Object.keys(metricsMap).length === 0);

  return (
    <>
      {nothingAvailable ? (
        <div className="animate-fade-in p-6">
          <div className="card-aurora p-8 rounded-2xl border border-zinc-700 text-center max-w-3xl mx-auto">
            <h2 className="text-2xl font-semibold text-zinc-100">Geospatial Hotspots</h2>
            <p className="text-sm text-zinc-400 mt-2">
              No location data available yet. Make sure your server poller is running and the analyzer is returning metrics.
            </p>
            <div className="mt-6 text-xs text-zinc-400">Tip: Use the admin poller endpoint to seed analyzer polling or check server logs.</div>
          </div>
        </div>
      ) : (
        <div className="animate-fade-in grid grid-cols-1 lg:grid-cols-3 gap-6 h-[82vh]">
          <div className="lg:col-span-2 card-aurora p-4 rounded-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-semibold text-zinc-200">Geospatial Hotspots</h2>
                <p className="text-xs text-zinc-400 mt-1">Click a country/row or a pin on the map to inspect posts and keywords.</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="relative">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search country or keyword..."
                    className="bg-zinc-900/40 border border-zinc-700 text-sm px-3 py-2 rounded-md focus:outline-none focus:ring-1 focus:ring-sky-500 w-64"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"><Search /></div>
                </div>

                <button
                  onClick={() => { setSearch(''); setHighlight(null); setSelectedCountry(null); }}
                  className="px-3 py-2 rounded-md bg-zinc-800 hover:bg-zinc-700 text-sm"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="h-[70vh] relative rounded-lg border border-zinc-700 overflow-hidden">
              {loadingMetrics && (
                <div className="absolute inset-0 z-20 flex items-center justify-center">
                  <Loader2 className="animate-spin mr-3 text-zinc-400" />
                </div>
              )}

              <WorldMap
                locations={locationsWithCoords}
                onCountryClick={(name) => {
                  const c = countriesSorted.find(x => x.name === name) ?? countriesSorted.find(x => x.name.split(',').pop()?.trim() === name);
                  if (c) setSelectedCountry(c);
                  setHighlight(name);
                }}
                highlight={highlight}
                showHeatmap={false}
              />

              <div className="absolute top-4 left-4 bg-zinc-900/60 border border-zinc-700 rounded-md p-3 w-64 backdrop-blur-sm">
                <div className="text-sm text-zinc-300 font-semibold">Top locations</div>
                <div className="mt-2 space-y-2 max-h-44 overflow-auto">
                  {filteredCountries.slice(0, 6).map((c) => (
                    <div key={c.name} className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm text-white font-medium">{c.name}</div>
                        <div className="text-xs text-zinc-400 mt-1">{c.keywords.slice(0, 3).join(', ') || '—'}</div>
                      </div>
                      <div style={{ minWidth: 90 }} className="text-right">
                        <div className="text-sm font-semibold text-rose-400">{c.count}</div>
                        <div className="text-xs text-zinc-500">{Math.round(c.proportion * 100)}%</div>
                      </div>
                    </div>
                  ))}
                  {filteredCountries.length === 0 && <div className="text-xs text-zinc-400">No locations match your filter.</div>}
                </div>
              </div>
            </div>
          </div>

          <div className="card-aurora p-4 rounded-xl">
            <h2 className="text-lg font-semibold mb-4 text-zinc-200">Locations</h2>

            <div className="space-y-2 overflow-y-auto h-[70vh] pr-2">
              {filteredCountries.map(c => (
                <button
                  key={c.name}
                  onClick={() => { setSelectedCountry(c); setHighlight(c.name); }}
                  className="w-full text-left p-3 rounded-md hover:bg-zinc-800/40 border border-zinc-700 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-white">{c.name}</div>
                    <div className="text-xs text-zinc-400 mt-1">{c.keywords.slice(0, 4).join(', ') || '—'}</div>
                  </div>
                  <div className="flex flex-col items-end">
                    <div className="font-bold text-rose-400">{c.count}</div>
                    <div className="text-xs text-zinc-500">{Math.round(c.proportion * 100)}%</div>
                  </div>
                </button>
              ))}

              {filteredCountries.length === 0 && <div className="text-zinc-400">No countries available.</div>}
            </div>
          </div>
        </div>
      )}

      <CountryModal country={selectedCountry} onClose={() => setSelectedCountry(null)} />
    </>
  );
}
