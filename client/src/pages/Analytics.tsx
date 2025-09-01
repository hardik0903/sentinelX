// client/src/pages/Analytics.tsx
import React, { useMemo, useState, useEffect } from 'react';
import type { Post } from '../types';
import { Loader2 } from 'lucide-react';

import Network3D from '../components/Network3D';
import Leaderboard from '../components/Leaderboard';
import { fetchNetworkGraph, fetchLeaderboard } from '../services/analytics';

type InfluencerRow = { username: string; posts: number; totalEng: number };

function safeNum(v: unknown) {
  const n = Number(v as any);
  return Number.isFinite(n) ? n : 0;
}

export default function Analytics({ posts }: { posts: Post[] }) {
  const [netData, setNetData] = useState<any | null>(null);
  const [leaderboard, setLeaderboard] = useState<Record<string, number> | null>(null);
  const [loadingNet, setLoadingNet] = useState(false);
  const [loadingLeader, setLoadingLeader] = useState(false);

  // keep posts count for header info
  const visible = useMemo(() => posts ?? [], [posts]);

  // fetch network graph + leaderboard from analytics service
  useEffect(() => {
    let cancelled = false;
    setLoadingNet(true);
    setLoadingLeader(true);

    (async () => {
      try {
        const data = await fetchNetworkGraph();
        if (!cancelled) setNetData(data ?? null);
      } catch (e) {
        console.warn('fetch network failed', e);
        if (!cancelled) setNetData(null);
      } finally {
        if (!cancelled) setLoadingNet(false);
      }
    })();

    (async () => {
      try {
        const lb = await fetchLeaderboard();
        if (!cancelled) setLeaderboard(lb ?? null);
      } catch (e) {
        console.warn('fetch leaderboard failed', e);
        if (!cancelled) setLeaderboard(null);
      } finally {
        if (!cancelled) setLoadingLeader(false);
      }
    })();

    return () => { cancelled = true; };
  }, []);

  return (
    <div className="animate-fade-in">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* header */}
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold text-white">Analytics</h1>
          <div className="text-sm text-zinc-400">{visible.length} posts indexed</div>
        </div>

        {/* Network + Leaderboard */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 card-aurora p-4 rounded-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-zinc-200">Network Graph</h3>
              <div className="text-xs text-zinc-400">Users ↔ keywords ↔ campaigns (interactive)</div>
            </div>

            <div className="relative h-[60vh] rounded-md border border-zinc-700 overflow-hidden">
              {loadingNet && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/40">
                  <Loader2 className="animate-spin mr-2 text-zinc-300" />
                  <div className="text-zinc-300">Loading network…</div>
                </div>
              )}

              <Network3D data={netData} />
            </div>

            {/* persistent legend shown under the Network box */}
            <div className="mt-3 mx-1">
              <div className="inline-block bg-zinc-900/85 border border-zinc-700 text-sm text-zinc-200 p-3 rounded-md">
                <div className="font-semibold text-white mb-1">Node legend</div>
                <div className="text-xs text-zinc-300 space-y-1">
                  <div className="flex items-center gap-2">
                    <span style={{ width: 12, height: 12, background: '#06b6d4', borderRadius: 6, display: 'inline-block' }} />
                    <span>Users (accounts)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span style={{ width: 12, height: 12, background: '#f97316', borderRadius: 6, display: 'inline-block' }} />
                    <span>Campaigns (topics)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span style={{ width: 12, height: 12, background: '#ef4444', borderRadius: 6, display: 'inline-block' }} />
                    <span>Keywords / hatewords</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3 text-xs text-zinc-400">Tip: click a dot to reveal the name; drag to rotate (mouse).</div>
          </div>

          <div className="card-aurora p-4 rounded-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-zinc-200">Leaderboard</h3>
              <div className="text-xs text-zinc-400">Top amplifiers (score)</div>
            </div>

            {loadingLeader ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="animate-spin text-zinc-400" />
              </div>
            ) : (
              <Leaderboard data={leaderboard} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
