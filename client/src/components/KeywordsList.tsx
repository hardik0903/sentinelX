// client/src/components/KeywordsList.tsx
import React from 'react';

export default function KeywordsList({ keywords } : { keywords: string[] | null }) {
  if (!keywords || keywords.length === 0) {
    return <div className="text-xs text-zinc-400">No new keywords discovered.</div>;
  }

  return (
    <div className="space-y-3">
      <div className="text-xs text-zinc-400">Recently discovered keywords</div>
      <div className="flex flex-wrap gap-2 mt-2">
        {keywords.map((k) => (
          <button
            key={k}
            className="px-3 py-1 rounded-full bg-gradient-to-r from-zinc-900/30 to-zinc-900/8 border border-zinc-700 text-xs text-sky-300 hover:scale-105 transition transform"
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}
