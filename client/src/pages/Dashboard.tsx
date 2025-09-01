// client/src/pages/Dashboard.tsx
import React, { useMemo, useState, useEffect } from 'react';
import OverviewCards from '../components/OverviewCards';
import SearchPanel from '../components/SearchPanel';
import type { Post } from '../types';
import { fetchTrending } from '../services/analytics';
import { RefreshCw } from 'lucide-react';

export default function Dashboard({ posts }: { posts: Post[] }) {
  // small helpers
  function getUser(p: unknown): string { return (p as any)?.tusername ?? 'unknown'; }
  function getTid(p: unknown): string | undefined { return (p as any)?.tid; }
  function getLocation(p: unknown): string { return (p as any)?.location ?? 'Unknown'; }
  function timeAgo(msSince: number) {
    const s = Math.floor((Date.now() - msSince) / 1000);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60); if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60); if (h < 24) return `${h}h`;
    const d = Math.floor(h / 24); return `${d}d`;
  }

  const feed = useMemo(() => posts.map((p) => ({
    tid: getTid(p) ?? `${getUser(p)}-${Math.random().toString(36).slice(2, 8)}`,
    user: getUser(p),
    impact: (p as any)?.impact?.description ?? '',
    location: getLocation(p),
    engage: (p as any)?.flaggedtype?.engageScore ?? 0,
    hated: (p as any)?.flaggedtype?.hatedScore ?? 0,
    received_at: (p as any)?.received_at ?? Date.now(),
    raw: p
  })), [posts]);

  const [trending, setTrending] = useState<Record<string, number> | null>(null);
  const [loadingTrending, setLoadingTrending] = useState(false);
  const [errorTrending, setErrorTrending] = useState<string | null>(null);

  async function loadTrending() {
    try {
      setLoadingTrending(true);
      setErrorTrending(null);
      const data = await fetchTrending();
      if (data && typeof data === 'object') setTrending(data as Record<string, number>);
      else setTrending(null);
    } catch (err: any) {
      console.warn('Dashboard trending fetch error', err);
      setErrorTrending(String(err?.message ?? err));
      setTrending(null);
    } finally {
      setLoadingTrending(false);
    }
  }

  useEffect(() => { loadTrending(); }, []);

  const trendingList = useMemo(() => {
    if (!trending) return [] as { kw: string; count: number }[];
    return Object.entries(trending)
      .map(([kw, count]) => ({ kw, count: Number(count || 0) }))
      .filter(x => x.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [trending]);

  function depthFromCount(count: number) {
    const v = Math.min(Math.max(count, 0), 200);
    return 8 + Math.round((v / 200) * 48); // 8..56
  }

  // compute max for progress bar denominator safely
  const maxCount = trendingList[0]?.count || 1;

  return (
    <div className="pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 animate-fade-in">

        <OverviewCards posts={posts} />

        <SearchPanel />

        {/* Full-width Trending panel — simplified, no extra controls */}
        <div>
          <div className="card-aurora p-6 rounded-3xl shadow-2xl border border-sky-900/20">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-2xl font-semibold text-white tracking-tight">Trending Hate Keywords</h2>
                <p className="text-sm text-zinc-400 mt-1">Most used keywords in flagged content. Click a tile to search for that keyword.</p>
              </div>

              <div>
                <button
                  onClick={loadTrending}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-sky-500 text-white text-sm shadow-lg transform hover:-translate-y-1 transition"
                  title="Refresh trends"
                >
                  <RefreshCw size={14} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
              </div>
            </div>

            <div className="mt-4">
              {loadingTrending ? (
                <div className="py-20 text-center text-zinc-400">Loading trending keywords…</div>
              ) : errorTrending ? (
                <div className="py-6 text-center text-rose-400">Failed to load trending: {errorTrending}</div>
              ) : (!trendingList.length) ? (
                <div className="py-20 text-center text-zinc-400">No trending keywords available</div>
              ) : (
                <div style={{ perspective: 1100 }}>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
                    {trendingList.map(({ kw, count }) => {
                      const depth = depthFromCount(count);

                      // box shadow strength derived from count, but tile size is fixed (no scale).
                      const boxShadow = `0 ${Math.max(8, Math.round(depth/1.2))}px ${Math.max(12, Math.round(depth*1.4))}px rgba(2,6,23,0.6)`;

                      return (
                        <button
                          key={kw}
                          onClick={() => {
                            try { window.dispatchEvent(new CustomEvent('narrativex:search', { detail: { q: kw } })); } catch { /* ignore */ }
                          }}
                          className="relative hover:z-20 transform-gpu hover:-translate-y-3 hover:rotate-1 transition-all duration-300 will-change-transform"
                          style={{ WebkitTapHighlightColor: 'transparent' }}
                          title={`Used in ${count} tweet${count === 1 ? '' : 's'}`}
                        >
                          <div
                            className="rounded-2xl p-4 h-28 flex flex-col justify-between text-left bg-[linear-gradient(180deg,rgba(255,255,255,0.02),rgba(255,255,255,0.007))] border"
                            style={{
                              boxShadow,
                              borderColor: 'rgba(255,255,255,0.02)'
                              // NOTE: no transform/scale here — all tiles have identical base size
                            }}
                          >
                            <div className="flex items-center justify-between">
                              <div className="text-sm font-semibold text-zinc-200 truncate max-w-[78%]">{kw}</div>
                              {/* immediate '×count' removed for visual cleanliness (count still in tooltip) */}
                            </div>

                            <div className="mt-2">
                              <div className="text-xs text-zinc-400">appears in {count} tweet{count === 1 ? '' : 's'}</div>
                              <div className="mt-2 h-1 w-full rounded-full bg-zinc-800 overflow-hidden">
                                <div style={{ width: `${Math.min(100, Math.round((count / maxCount) * 100))}%` }} className="h-1 rounded-full bg-gradient-to-r from-rose-400 via-pink-400 to-amber-300" />
                              </div>
                            </div>
                          </div>

                          {/* soft back halo for subtle 3D depth */}
                          <div aria-hidden className="absolute inset-0 -z-10 rounded-2xl" style={{ filter: 'blur(18px)', background: 'radial-gradient(closest-side, rgba(99,102,241,0.08), transparent 40%)', transform: 'translateY(6px) scale(1.02)' }} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
