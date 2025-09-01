// client/src/components/Header.tsx
import React from 'react';
import { LayoutDashboard, Rss, BarChart3, Globe, MapPin, List } from 'lucide-react';

type Page = 'dashboard' | 'feed' | 'analytics' | 'geolocation' | 'campaigns';

export default function Header({
  isConnected,
  currentPage,
  setCurrentPage
}: {
  isConnected: boolean;
  currentPage: Page;
  setCurrentPage: (p: Page) => void;
}) {
  const nav: { key: Page; label: string; Icon: any }[] = [
    { key: 'dashboard', label: 'Home', Icon: LayoutDashboard },
    { key: 'feed', label: 'Feed', Icon: List },
    { key: 'analytics', label: 'Analytics', Icon: BarChart3 },
    { key: 'geolocation', label: 'Geolocation', Icon: MapPin },
    { key: 'campaigns', label: 'Campaigns', Icon: Globe },
  ];

  return (
    <header className="flex-shrink-0 px-6 py-4 bg-transparent border-b border-zinc-800 backdrop-blur-sm z-20">
      <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        {/* Left: Logo + Tagline */}
        <div className="flex items-start gap-3">
          <button
            className="logo-gradient flex flex-col items-start select-none no-underline bg-none border-none p-0"
            onClick={() => setCurrentPage('dashboard')}
            aria-label="SentinelX"
            title="SentinelX — Detecting Threats, Defending Truth."
          >
            <span className="text-2xl md:text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-rose-400 to-fuchsia-500">
              <span style={{ textTransform: 'lowercase' }}>Sentinel</span>
              <span style={{ fontVariantCaps: 'normal', marginLeft: 2, fontWeight: 900 }}>X</span>
            </span>

            <span className="header-tagline mt-1 text-sm text-zinc-300">
              Detecting Threats, Defending Truth.
            </span>
          </button>
        </div>

        {/* Middle: nav */}
        <nav className="w-full md:w-auto order-last md:order-none">
          <div className="flex items-center justify-center md:justify-start gap-2 bg-zinc-900/20 border border-zinc-800 rounded-md p-1">
            {nav.map(n => {
              const ActiveIcon = n.Icon;
              const active = currentPage === n.key;
              return (
                <button
                  key={n.key}
                  onClick={() => setCurrentPage(n.key)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors duration-150 ${active ? 'bg-rose-600/12 text-rose-300 ring-1 ring-rose-400/20' : 'text-zinc-400 hover:bg-zinc-800/30'}`}
                >
                  <ActiveIcon size={16} />
                  <span className="hidden sm:inline">{n.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Right: connection status */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
            <span className="text-xs font-medium text-zinc-300">{isConnected ? 'LIVE' : 'OFFLINE'}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
