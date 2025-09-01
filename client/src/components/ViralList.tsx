// client/src/components/ViralList.tsx
import React, { useMemo } from 'react';

type Props = { data: Record<string, number> | null };

function niceNumber(n: number) {
  if (n >= 1000) return n.toFixed(1);
  return n.toFixed(3).replace(/\.?0+$/, '');
}

export default function ViralList({ data }: Props) {
  const sorted = useMemo(() => {
    if (!data) return [];
    return Object.entries(data)
      .map(([username, score]) => ({ username, score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 18);
  }, [data]);

  if (!data) {
    return <div className="text-xs text-zinc-400">No viral data available.</div>;
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {sorted.map((row, i) => {
        const pct = Math.min(100, Math.round((row.score / (sorted[0]?.score || 1)) * 100));
        return (
          <div key={row.username} className="p-3 rounded-xl bg-gradient-to-br from-zinc-900/40 to-zinc-900/10 border border-zinc-700 transform hover:translate-y-[-3px] transition-shadow shadow-md">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full flex items-center justify-center bg-[#0f172a] border border-zinc-700">
                  <div className="text-sm font-semibold text-rose-300">{i + 1}</div>
                </div>
                <div>
                  <div className="text-sm font-semibold text-sky-300">{row.username}</div>
                  <div className="text-xs text-zinc-400 mt-0.5">score {niceNumber(row.score)}</div>
                </div>
              </div>

              <div className="w-36">
                <div className="w-full bg-zinc-800 rounded-full h-2 overflow-hidden">
                  <div style={{ width: `${pct}%` }} className="h-2 rounded-full bg-gradient-to-r from-rose-400 to-sky-400" />
                </div>
                <div className="text-xs text-zinc-400 text-right mt-1">{pct}%</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
