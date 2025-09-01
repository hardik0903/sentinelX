// client/src/components/StatCard.tsx
import type { ReactNode } from 'react';

export default function StatCard({ icon, title, value, description }: { icon: ReactNode; title: string; value: string; description: string; }) {
  return (
    <div className="card-aurora p-4 rounded-xl">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-lg flex items-center justify-center" style={{ background: 'linear-gradient(135deg, rgba(239,68,68,0.15), rgba(59,130,246,0.12))' }}>
          {icon}
        </div>
        <div className="flex-1">
          <div className="flex justify-between items-start">
            <div>
              <div className="text-sm text-zinc-300">{title}</div>
              <div className="text-2xl font-semibold text-white mt-1">{value}</div>
            </div>
            <div className="text-xs text-zinc-400">{description}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
