// client/src/pages/Feed.tsx
import React, { useEffect, useState, useCallback } from 'react';
import type { Post } from '../types';
import { Loader2, RefreshCw } from 'lucide-react';
import Modal from '../components/Modal';
import ViralList from '../components/ViralList';
import HatedList from '../components/HatedList';
import KeywordsList from '../components/KeywordsList';
import { fetchMostViral, fetchMostHated, fetchNewKeywords } from '../services/analytics';

type ViralResp = Record<string, number> | null;
type HatedResp = Array<{ hate_score: number; tweet: string }> | null;

export default function Feed({ posts }: { posts: Post[] }) {
  // analytics data
  const [viral, setViral] = useState<ViralResp>(null);
  const [hated, setHated] = useState<HatedResp>(null);
  const [keywords, setKeywords] = useState<string[] | null>(null);

  // loading states
  const [loadingViral, setLoadingViral] = useState(false);
  const [loadingHated, setLoadingHated] = useState(false);
  const [loadingKeywords, setLoadingKeywords] = useState(false);

  const [error, setError] = useState<string | null>(null);

  // modal for showing a hated tweet detail
  const [tweetModal, setTweetModal] = useState<{ tweet: string; hate_score: number } | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    setLoadingViral(true);
    setLoadingHated(true);
    setLoadingKeywords(true);

    try {
      const [viralResp, hatedResp, kwResp] = await Promise.all([
        fetchMostViral().catch((e) => { console.warn('fetchMostViral', e); return null; }),
        fetchMostHated().catch((e) => { console.warn('fetchMostHated', e); return null; }),
        fetchNewKeywords().catch((e) => { console.warn('fetchNewKeywords', e); return null; })
      ]);

      setViral(viralResp);
      setHated(hatedResp);
      setKeywords(kwResp);
    } catch (e: any) {
      console.error('loadAll error', e);
      setError('Failed to load analytics. Please check server/network.');
    } finally {
      setLoadingViral(false);
      setLoadingHated(false);
      setLoadingKeywords(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function fmtScore(n?: number | null) {
    if (n == null) return '—';
    if (n >= 100) return Math.round(n).toString();
    return Number(n).toFixed(2);
  }

  // copy-to-clipboard helper with graceful fallback
  async function copyText(text: string) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
    } catch (e) {
      console.warn('copy failed', e);
    }
  }

  return (
    <div className="animate-fade-in">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-white">Feed — Analytics</h1>
            <div className="text-sm text-zinc-400 mt-1">Snapshot: Most viral accounts & most-hated tweets</div>
          </div>

          {/* Refresh (no posts count) */}
          <div className="flex items-center gap-3">
            <button
              onClick={loadAll}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-gradient-to-br from-zinc-800/50 to-zinc-900/40 border border-zinc-700 hover:from-zinc-700/60 hover:to-zinc-900/55 transition transform-gpu active:scale-95"
              aria-label="Refresh analytics"
            >
              <RefreshCw className="h-4 w-4 text-zinc-300" />
              <span className="text-xs text-zinc-300">Refresh</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-md bg-rose-900/30 text-rose-300 text-sm border border-rose-800">
            {error}
          </div>
        )}

        {/* New Keywords box — placed above analytics */}
        <div className="card-aurora p-4 rounded-2xl transform-gpu" style={{ perspective: 900 }}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-lg font-semibold text-zinc-200">Newly Discovered Keywords</h2>
              <div className="text-xs text-zinc-400">Recent keywords detected by the analyzer — click to copy</div>
            </div>
            <div className="text-xs text-zinc-400">
              {loadingKeywords && <span className="inline-flex items-center gap-2"><Loader2 className="animate-spin h-4 w-4" /> loading</span>}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {keywords && keywords.length > 0 ? keywords.map((kw) => {
              const id = `kw-${btoa(kw).slice(0, 8)}`;
              return (
                <button
                  key={id}
                  id={id}
                  onClick={async () => {
                    await copyText(kw);
                    const el = document.getElementById(id);
                    if (el) {
                      el.animate([
                        { transform: 'translateY(0) scale(1)', boxShadow: '0 8px 30px rgba(2,6,23,0.45)' },
                        { transform: 'translateY(-4px) scale(1.02)', boxShadow: '0 18px 48px rgba(2,6,23,0.6)' },
                        { transform: 'translateY(0) scale(1)', boxShadow: '0 8px 30px rgba(2,6,23,0.45)' }
                      ], { duration: 500, easing: 'ease' });
                    }
                  }}
                  className="px-3 py-2 bg-gradient-to-br from-zinc-900/60 to-zinc-900/30 border border-zinc-700 text-sm text-zinc-100 rounded-2xl shadow-[0_12px_30px_rgba(2,6,23,0.45)] hover:translate-y-[-2px] transform transition"
                  title="Click to copy keyword"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tracking-wide">{kw}</span>
                    <span className="text-xs text-amber-300 bg-amber-900/10 px-2 py-0.5 rounded-full">new</span>
                  </div>
                </button>
              );
            }) : (
              <div className="text-sm text-zinc-400">No new keywords right now.</div>
            )}
          </div>
        </div>

        {/* Main two-column area: Most Viral and Most Hated side-by-side */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Most Viral card */}
          <div
            className="relative card-aurora p-5 rounded-2xl transform-gpu"
            style={{ perspective: 1000 }}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-semibold text-zinc-200">Most Viral</h3>
                <div className="text-xs text-zinc-400">Top amplifiers — engagement score</div>
              </div>
              <div className="text-xs text-zinc-400">Engagement</div>
            </div>

            {loadingViral && (
              <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-black/30">
                <Loader2 className="animate-spin text-zinc-300" />
              </div>
            )}

            <div className="min-h-[260px]">
              {viral && Object.keys(viral).length > 0 ? (
                <ViralList data={viral} renderScore={(s) => fmtScore(s)} onCopy={(handle) => copyText(handle)} />
              ) : (
                !loadingViral && (
                  <div className="h-full flex items-center justify-center text-zinc-400">
                    No viral accounts detected.
                  </div>
                )
              )}
            </div>

            <div className="mt-4 w-full h-0.5 rounded-full bg-gradient-to-r from-transparent via-zinc-700/40 to-transparent" />
          </div>

          {/* Most Hated card */}
          <div
            className="relative card-aurora p-5 rounded-2xl transform-gpu"
            style={{ perspective: 1000 }}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-semibold text-zinc-200">Most Hated</h3>
                <div className="text-xs text-zinc-400">Highest hate-score tweets (click a row to view)</div>
              </div>
              <div className="text-xs text-zinc-400">Hate</div>
            </div>

            {loadingHated && (
              <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-black/30">
                <Loader2 className="animate-spin text-zinc-300" />
              </div>
            )}

            <div className="min-h-[260px]">
              {hated && hated.length > 0 ? (
                <HatedList data={hated} onOpen={(t) => setTweetModal(t)} renderScore={(s) => fmtScore(s)} />
              ) : (
                !loadingHated && (
                  <div className="h-full flex items-center justify-center text-zinc-400">
                    No highly-hated tweets found.
                  </div>
                )
              )}
            </div>

            <div className="mt-4 w-full h-0.5 rounded-full bg-gradient-to-r from-transparent via-zinc-700/40 to-transparent" />
          </div>
        </div>
      </div>

      {/* Modal for hated tweet detail */}
      <Modal
        open={!!tweetModal}
        title={tweetModal ? `Hate score: ${fmtScore(tweetModal.hate_score)}` : undefined}
        onClose={() => setTweetModal(null)}
      >
        {tweetModal && (
          <div className="space-y-3">
            <div className="text-sm text-zinc-300">{tweetModal.tweet}</div>
            <div className="text-xs text-zinc-400">Hate score: <span className="font-semibold text-rose-400">{fmtScore(tweetModal.hate_score)}</span></div>
          </div>
        )}
      </Modal>
    </div>
  );
}