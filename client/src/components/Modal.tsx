// client/src/components/Modal.tsx
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

export default function Modal({
  open,
  onClose,
  children,
  title,
  subtitle,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  subtitle?: string;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      {/* backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* modal panel */}
      <div className="relative w-full max-w-3xl max-h-[90vh] overflow-auto rounded-2xl card-aurora border border-zinc-700 p-6 z-10 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            {title && <h3 className="text-2xl md:text-3xl font-extrabold text-white">{title}</h3>}
            {subtitle && <p className="text-sm text-zinc-300 mt-1">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="p-2 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-800/40">
            <X />
          </button>
        </div>

        <div>{children}</div>
      </div>
    </div>
  );
}
