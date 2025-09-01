// client/src/App.tsx
import React, { useEffect, useMemo, useState } from 'react';
import Header from './components/Header';
import Dashboard from './pages/Dashboard';
import Feed from './pages/Feed';
import Analytics from './pages/Analytics';
import Geolocation from './pages/Geolocation';
import Campaigns from './pages/Campaigns';

import type { ApiPost, Post } from './types';

import { fetchApiPosts, normalize } from './services/api';
import { io, Socket } from 'socket.io-client';

type Page = 'dashboard' | 'feed' | 'analytics' | 'geolocation' | 'campaigns';

const BACKEND_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5001';

export default function App() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [page, setPage] = useState<Page>('dashboard');

  useEffect(() => {
    let s: Socket | null = null;

    (async () => {
      try {
        const apiPosts: ApiPost[] = await fetchApiPosts();
        const normalized: Post[] = apiPosts.map(normalize);
        setPosts(normalized);
      } catch (e) {
        console.error('Failed to fetch posts', e);
      }

      try {
        s = io(BACKEND_URL, { transports: ['websocket'] });
        s.on('connect', () => setIsConnected(true));
        s.on('disconnect', () => setIsConnected(false));
        s.on('new_flagged_post', (p: any) => {
          try {
            const normalized = normalize(p as ApiPost);
            setPosts(prev => [normalized, ...prev].slice(0, 400));
          } catch (err) {
            console.warn('Received post in unexpected shape, ignoring:', err, p);
          }
        });
      } catch (e) {
        console.warn('Socket unavailable, continuing without real-time');
      }
    })();

    return () => { if (s) s.disconnect(); };
  }, []);

  const content = useMemo(() => {
    if (page === 'dashboard') return <Dashboard posts={posts} />;
    if (page === 'feed') return <Feed posts={posts} />;
    if (page === 'analytics') return <Analytics posts={posts} />;
    if (page === 'geolocation') return <Geolocation posts={posts} />;
    return <Campaigns />;
  }, [page, posts]);

  return (
    <div className="bg-transparent min-h-screen text-zinc-200 font-sans flex flex-col relative">
      <div className="aurora-background"></div>
      <Header isConnected={isConnected} currentPage={page} setCurrentPage={setPage} />
      <main className="flex-1 p-6 overflow-auto">
        {content}
      </main>
    </div>
  );
}
