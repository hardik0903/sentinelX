// client/src/components/CampaignModal.tsx
import React from 'react';
import Modal from './Modal';
import type { CampaignItem } from '../types';
import { ExternalLink } from 'lucide-react';

export default function CampaignModal({ open, onClose, item }: { open: boolean; onClose: () => void; item?: CampaignItem }) {
  if (!open || !item) return null;

  const isAnti = String(item.label ?? '').toLowerCase().includes('anti');

  return (
    <Modal open={open} onClose={onClose} title={item.name.replace(/_/g, ' ')} subtitle={`${item.topic.replace(/_/g, ' ')} • ${item.label}`}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`px-2 py-1 rounded-md text-xs font-semibold ${isAnti ? 'bg-rose-600 text-rose-50' : 'bg-emerald-600 text-emerald-50'} ring-1 ring-white/6`}>
              {item.label}
            </div>
            <div className="text-sm text-zinc-300">{item.topic.replace(/_/g, ' ')}</div>
          </div>

          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <ExternalLink />
            <span>Examples provided by analyzer</span>
          </div>
        </div>

        <div>
          <h4 className="text-sm text-zinc-400 mb-3">Examples ({item.examples.length})</h4>
          <div className="grid gap-3">
            {item.examples.map((ex, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg bg-gradient-to-r from-zinc-900/30 to-zinc-900/10 border border-zinc-800 text-sm text-zinc-200"
              >
                <div className="whitespace-pre-wrap leading-relaxed">{ex}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
