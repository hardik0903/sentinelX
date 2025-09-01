// client/src/pages/Campaigns.tsx
import React, { useEffect, useMemo, useState } from 'react';
import { Search, Loader2, Globe, FileText } from 'lucide-react';
import type { CampaignItem, RawCampaignsResponse } from '../types';
import { fetchCampaigns } from '../services/api';
import CampaignCard from '../components/CampaignCard';
import CampaignModal from '../components/CampaignModal';

export default function Campaigns() {
  const [items, setItems] = useState<CampaignItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [selected, setSelected] = useState<CampaignItem | null>(null);

  async function load() {
    setError(null);
    setLoading(true);
    try {
      const data = await fetchCampaigns();
      setItems(data);
    } catch (e: any) {
      console.error(e);
      setError('Failed to load campaigns. Try reloading.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const topics = useMemo(() => Array.from(new Set(items.map(i => i.topic))).sort(), [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = items.slice();
    if (selectedTopic) out = out.filter(i => i.topic === selectedTopic);
    if (q) {
      out = out.filter(i =>
        i.name.toLowerCase().includes(q) ||
        i.topic.toLowerCase().includes(q) ||
        i.label.toLowerCase().includes(q) ||
        i.examples.join(' ').toLowerCase().includes(q)
      );
    }
    out.sort((a,b) => b.examples.length - a.examples.length);
    return out;
  }, [items, query, selectedTopic]);

  return (
    <div className="animate-fade-in max-w-[1400px] mx-auto">
      <div className="flex items-center justify-between mb-6 gap-6">
        <div>
          <h1 className="text-3xl font-extrabold text-zinc-100 tracking-tight">Campaigns</h1>
          <p className="text-sm text-zinc-400 mt-1 max-w-lg">Discover global & local campaigns — examples surfaced from the analyzer. Use search and topics to focus.</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search topic, campaign or example text..."
              className="pl-10 pr-4 py-2 rounded-xl bg-zinc-900/40 border border-zinc-700 text-sm text-zinc-200 w-80 focus:ring-1 focus:ring-sky-500 outline-none transition-shadow shadow-sm"
            />
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"><Search /></div>
          </div>

          <button
            title="Reload"
            onClick={() => load()}
            className="px-3 py-2 rounded-lg bg-gradient-to-r from-zinc-800/60 to-zinc-900/40 border border-zinc-700 text-sm text-zinc-200 hover:shadow-lg transition-shadow"
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Topics column */}
        <aside className="lg:col-span-1 p-4 rounded-2xl border border-zinc-700 bg-zinc-900/30 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold text-zinc-200">Topics</h4>
            <div className="text-xs text-zinc-400">{topics.length}</div>
          </div>

          <div className="space-y-2 max-h-[64vh] overflow-auto pr-2">
            <button
              onClick={() => setSelectedTopic(null)}
              className={`w-full text-left p-2 rounded-md transition-colors ${selectedTopic == null ? 'bg-rose-600/12 ring-1 ring-rose-600/10' : 'hover:bg-zinc-800/30'}`}
            >
              <div className="text-sm text-white font-medium">All topics</div>
            </button>

            {topics.map(t => (
              <button
                key={t}
                onClick={() => setSelectedTopic(selectedTopic === t ? null : t)}
                className={`w-full text-left p-2 rounded-md transition-colors ${selectedTopic === t ? 'bg-rose-600/12 ring-1 ring-rose-600/10' : 'hover:bg-zinc-800/30'}`}
              >
                <div className="text-sm text-white font-medium">{t.replace(/_/g,' ')}</div>
                <div className="text-xs text-zinc-400 mt-1">{items.filter(i => i.topic===t).length} campaigns</div>
              </button>
            ))}
          </div>
        </aside>

        {/* Cards grid */}
        <section className="lg:col-span-3 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {loading && (
              <div className="col-span-full p-8 flex items-center justify-center">
                <Loader2 className="animate-spin mr-3" />
                <div className="text-zinc-400">Loading campaigns…</div>
              </div>
            )}

            {!loading && error && (
              <div className="col-span-full p-4 bg-rose-900/10 border border-rose-800 rounded text-rose-200">
                {error}
              </div>
            )}

            {!loading && !error && filtered.length === 0 && (
              <div className="col-span-full p-6 bg-zinc-900/30 border border-zinc-700 rounded text-zinc-400">
                No campaigns found.
              </div>
            )}

            {!loading && !error && filtered.map(item => (
              <CampaignCard key={item.id} campaign={item} onOpen={() => setSelected(item)} />
            ))}
          </div>
        </section>
      </div>

      <CampaignModal open={!!selected} onClose={() => setSelected(null)} item={selected ?? undefined} />
    </div>
  );
}
