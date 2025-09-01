// client/src/components/HatedList.tsx
import React from 'react';
import { Copy } from 'lucide-react';

type Item = { hate_score: number; tweet: string };
export default function HatedList({ data, onOpen } : { data: Item[] | null; onOpen: (t: Item) => void }) {
  if (!data || data.length === 0) {
    return <div className="text-xs text-zinc-400">No hateful tweets available.</div>;
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {data.slice(0, 12).map((it, idx) => (
        <div key={idx} className="p-3 rounded-xl bg-gradient-to-br from-zinc-900/30 to-zinc-900/6 border border-zinc-700">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <div className="text-sm text-zinc-300 line-clamp-3">{it.tweet}</div>
              <div className="mt-2 flex items-center gap-2">
                <div className="text-xs text-zinc-400">Hate</div>
                <div className="text-xs font-semibold text-rose-400">{it.hate_score.toFixed(3)}</div>
              </div>
            </div>

            <div className="flex flex-col items-end gap-2">
              <button
                onClick={() => onOpen(it)}
                className="px-2 py-1 rounded bg-zinc-800/40 text-xs text-zinc-200 hover:bg-zinc-800/65 transition"
              >
                View
              </button>

              <button
                onClick={() => {
                  navigator.clipboard?.writeText(it.tweet);
                }}
                title="Copy tweet"
                className="p-1 rounded bg-zinc-800/30 hover:bg-zinc-800/60 transition"
              >
                <Copy className="h-4 w-4 text-zinc-300" />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
