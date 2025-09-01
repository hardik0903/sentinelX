// client/src/components/CampaignCard.tsx
import React from 'react';
import type { CampaignItem } from '../types';
import { ExternalLink } from 'lucide-react';

export default function CampaignCard({
  campaign,
  onOpen
}: {
  campaign: CampaignItem;
  onOpen?: () => void;
}) {
  const isAnti = campaign.label?.toLowerCase().includes('anti');
  const badgeColor = isAnti ? 'bg-rose-600 text-rose-50' : 'bg-emerald-600 text-emerald-50';
  return (
    <div
      onClick={() => onOpen?.()}
      role="button"
      tabIndex={0}
      className="p-4 rounded-2xl bg-gradient-to-b from-zinc-900/40 to-zinc-900/10 border border-zinc-700 shadow-sm hover:shadow-lg hover:scale-[1.01] transition-transform transform cursor-pointer"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <div className={`px-2 py-1 rounded-md text-xs font-semibold ${badgeColor} ring-1 ring-white/3`}>{campaign.label}</div>
            <div className="text-base text-zinc-100 font-semibold truncate">{campaign.name.replace(/_/g, ' ')}</div>
          </div>
          <div className="text-xs text-zinc-400 mt-2">{campaign.topic.replace(/_/g, ' ')}</div>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-zinc-400 text-sm">Open</div>
          <div className="p-2 rounded-md bg-zinc-800/30 border border-zinc-700">
            <ExternalLink size={16} />
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-2">
        {campaign.examples.slice(0, 4).map((ex, i) => (
          <div key={i} className="text-sm text-zinc-200 bg-zinc-900/20 px-3 py-2 rounded-md border border-zinc-800 truncate">
            {ex.length > 120 ? ex.slice(0, 120) + '…' : ex}
          </div>
        ))}

        {campaign.examples.length > 4 && (
          <div className="text-xs text-zinc-400 mt-1">+{campaign.examples.length - 4} more examples</div>
        )}
      </div>
    </div>
  );
}
