// client/src/components/Leaderboard.tsx
import React from 'react';

type Props = { data: Record<string, number> | null };

export default function Leaderboard({ data }: Props) {
  if (!data || Object.keys(data).length === 0) {
    return <div className="text-zinc-400 text-sm py-6">No leaderboard data available.</div>;
  }

  // convert to sorted array
  const arr = Object.entries(data).map(([username, score]) => ({ username, score }))
    .sort((a, b) => b.score - a.score);

  return (
    <div className="space-y-2">
      {arr.slice(0, 20).map((r, i) => (
        <div key={r.username} className="flex items-center justify-between p-2 rounded-md hover:bg-zinc-800/30 cursor-default border border-transparent">
          <div className="flex items-center gap-3">
            <div className="text-xs text-zinc-400 w-6 text-right">{i + 1}</div>
            <div className="font-semibold text-sky-300">{r.username}</div>
          </div>
          <div className="text-rose-400 font-bold">{typeof r.score === 'number' ? r.score.toFixed ? r.score.toFixed(2) : String(r.score) : String(r.score)}</div>
        </div>
      ))}
      <div className="text-xs text-zinc-500 mt-2">Scores come from the analyzer service (higher = stronger activity).</div>
    </div>
  );
}
