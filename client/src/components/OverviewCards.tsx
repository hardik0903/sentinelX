// client/src/components/OverviewCards.tsx
import React, { useMemo, useState, useEffect } from 'react';
import axios from 'axios';
import { Activity, Zap, Megaphone } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer } from 'recharts';
import type { Post } from '../types';
import { fetchLeaderboard, fetchMostViral, fetchMostHated } from '../services/analytics';

type Props = { posts: Post[] };

function Sparkline({ data }: { data: number[] }) {
  const points = data.map((v, i) => ({ i, v }));
  if (!points.length) return <div className="h-8" />;
  return (
    <div className="h-8 w-32">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points}>
          <defs>
            <linearGradient id="sparkGrad" x1="0" x2="1">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.9} />
              <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.9} />
            </linearGradient>
          </defs>
          <Line dataKey="v" stroke="url(#sparkGrad)" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function OverviewCards({ posts }: Props) {
  // local avg engage (fallback from posts if needed)
  const avgEngageLocal = posts.length
    ? posts.reduce((s, p) => s + (p.flaggedtype?.engageScore || 0), 0) / posts.length
    : 0;

  // "amplifierSpark" extracted (safe)
  const { amplifierSpark } = useMemo(() => {
    const inf: Record<string, { score: number; engages: number[] }> = {};
    posts.forEach((p) => {
      const name = p.tusername || 'unknown';
      const impact = (p.flaggedtype?.flaggedscore || 0) * (p.flaggedtype?.engageScore || 0);
      if (!inf[name]) inf[name] = { score: 0, engages: [] };
      inf[name].score += impact;
      inf[name].engages.push(Math.round(p.flaggedtype?.engageScore || 0));
    });
    const top = Object.entries(inf).sort((a, b) => b[1].score - a[1].score)[0];
    return { amplifierSpark: top ? (top[1].engages ?? []).slice(-12) : [] };
  }, [posts]);

  // Top hated account (leaderboard)
  const [topHatedUser, setTopHatedUser] = useState<string | null>(null);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);

  // Avg viral (most_viral)
  const [avgViralScore, setAvgViralScore] = useState<number | null>(null);
  const [loadingViral, setLoadingViral] = useState(false);

  // Avg hate score (most_hated)
  const [avgHateScore, setAvgHateScore] = useState<number | null>(null);
  const [loadingHate, setLoadingHate] = useState(false);

  // campaigns count
  const [campaignCount, setCampaignCount] = useState<number | null>(null);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);

  // leaderboard fetch
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingLeaderboard(true);
        const data = await fetchLeaderboard();
        if (!mounted) return;

        if (data && typeof data === 'object' && Object.keys(data).length) {
          const entries = Object.entries(data)
            .map(([u, s]) => ({ u, s: Number(s) || 0 }))
            .sort((a, b) => b.s - a.s);
          if (entries.length) setTopHatedUser(entries[0].u);
          else setTopHatedUser(null);
        } else {
          setTopHatedUser(null);
        }
      } catch (err) {
        console.warn('[OverviewCards] fetchLeaderboard failed:', err);
        setTopHatedUser(null);
      } finally {
        if (mounted) setLoadingLeaderboard(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // most_viral fetch -> avg
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingViral(true);
        const data = await fetchMostViral();
        if (!mounted) return;

        if (data && typeof data === 'object') {
          const vals = Object.values(data)
            .map((v) => Number(v))
            .filter((n) => Number.isFinite(n));
          if (vals.length) {
            const sum = vals.reduce((s, v) => s + v, 0);
            setAvgViralScore(sum / vals.length);
          } else {
            setAvgViralScore(null);
          }
        } else {
          setAvgViralScore(null);
        }
      } catch (err) {
        console.warn('[OverviewCards] fetchMostViral failed:', err);
        setAvgViralScore(null);
      } finally {
        if (mounted) setLoadingViral(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // most_hated fetch -> average hate_score
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingHate(true);
        const data = await fetchMostHated();
        if (!mounted) return;

        if (Array.isArray(data) && data.length) {
          const vals = data
            .map((d: any) => Number(d?.hate_score ?? d?.score ?? d?.hated ?? 0))
            .filter((n) => Number.isFinite(n));
          setAvgHateScore(vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null);
        } else if (data && typeof data === 'object') {
          const vals = Object.values(data)
            .map((v) => Number(v))
            .filter((n) => Number.isFinite(n));
          setAvgHateScore(vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null);
        } else {
          setAvgHateScore(null);
        }
      } catch (err) {
        console.warn('[OverviewCards] fetchMostHated failed:', err);
        setAvgHateScore(null);
      } finally {
        if (mounted) setLoadingHate(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // campaigns count fetch (robust)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingCampaigns(true);
        const apiPath = (import.meta.env.VITE_CAMPAIGNS_API as string) ?? '/api/campaigns';
        const resp = await axios.get(apiPath, { timeout: 20000 });
        if (!mounted) return;
        const data = resp.data;

        if (Array.isArray(data)) {
          setCampaignCount(data.length);
          return;
        }

        if (data && typeof data === 'object') {
          // count top-level categories aggregated leaf counts
          let total = 0;
          for (const topKey of Object.keys(data)) {
            const inner = data[topKey];
            if (!inner) continue;
            if (Array.isArray(inner)) {
              total += inner.length;
            } else if (typeof inner === 'object') {
              total += Object.keys(inner).length;
            } else {
              total += 1;
            }
          }
          setCampaignCount(total);
          return;
        }

        setCampaignCount(null);
      } catch (err) {
        console.warn('[OverviewCards] fetch campaigns failed:', err);
        setCampaignCount(null);
      } finally {
        if (mounted) setLoadingCampaigns(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="card-aurora p-4 rounded-2xl shadow-sm border border-zinc-700/40">{children}</div>
  );

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
      {/* Top Hated Account */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="icon-circle gradient-rose">
            <Megaphone size={20} />
          </div>

          <div className="flex-1">
            <div>
              <div className="text-xs text-rose-100 font-semibold tracking-widest">TOP HATED ACCOUNT</div>
              <div className="mt-2">
                <div className="text-3xl md:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-rose-400 via-pink-400 to-amber-300">
                  {loadingLeaderboard ? 'Loading…' : topHatedUser ?? '—'}
                </div>
                <div className="mt-2 text-sm text-zinc-400"></div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Avg Engage (from most_viral API) */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="icon-circle gradient-blue">
            <Zap size={20} />
          </div>

          <div className="flex-1">
            <div>
              <div className="text-xs text-sky-100 font-semibold tracking-widest">AVG ENGAGE (MOST VIRAL)</div>
              <div className="mt-2">
                <div className="text-3xl md:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-indigo-400 to-emerald-300">
                  {loadingViral ? 'Loading…' : (avgViralScore != null ? avgViralScore.toFixed(2) : (avgEngageLocal ? avgEngageLocal.toFixed(2) : '—'))}
                </div>
                <div className="mt-2 text-sm text-zinc-400"></div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Average Hate Score */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="icon-circle gradient-purple">
            <Zap size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <div>
              <div className="text-xs text-purple-100 font-semibold tracking-widest">AVG HATE SCORE</div>
              <div className="mt-2">
                <div className="text-3xl md:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-fuchsia-400 to-pink-400">
                  {loadingHate ? 'Loading…' : (avgHateScore != null ? avgHateScore.toFixed(3) : '—')}
                </div>
                <div className="mt-2 text-sm text-zinc-400"></div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Total Campaigns */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="icon-circle gradient-green">
            <Activity size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <div>
              <div className="text-xs text-emerald-100 font-semibold tracking-widest">TOTAL CAMPAIGNS</div>
              <div className="mt-2">
                <div className="text-3xl md:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-green-400 to-lime-300">
                  {loadingCampaigns ? 'Loading…' : (campaignCount != null ? String(campaignCount) : '—')}
                </div>
                <div className="mt-2 text-sm text-zinc-400"></div>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
