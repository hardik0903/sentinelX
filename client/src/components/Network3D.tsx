// client/src/components/Network3D.tsx
import React, { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Network3D (improved click/touch)
 * - Labels hidden by default; clicking/tapping a node reveals it.
 * - Larger invisible hit area for reliable clicks/taps.
 * - Nodes rendered back-to-front using projection z (fixes occlusion + hit behavior).
 *
 * Data shape: { campaign: { [campaign]: { [username]: { hatekeywords: string[] } } }, hatewords: { [word]: { [username]: { campaigns: string[] } } } }
 */

type Props = { data: any | null };

type Node = {
  id: string;
  label: string;
  type: 'user' | 'campaign' | 'keyword';
  x: number;
  y: number;
  z: number;
  size: number;
};

type Link = { source: string; target: string };

function randRange(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

export default function Network3D({ data }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [links, setLinks] = useState<Link[]>([]);
  const [angleX, setAngleX] = useState(10);
  const [angleY, setAngleY] = useState(-15);
  const [hover, setHover] = useState<{ id: string | null; x: number; y: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // drag-to-rotate
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let dragging = false;
    let lastX = 0, lastY = 0;

    function onDown(e: MouseEvent) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      // prevent text selection while dragging
      e.preventDefault();
    }
    function onMove(e: MouseEvent) {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      setAngleY(a => a + dx * 0.15);
      setAngleX(a => Math.max(-60, Math.min(60, a - dy * 0.15)));
    }
    function onUp() { dragging = false; }
    el.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      el.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  // Build nodes/links from incoming data
  useEffect(() => {
    if (!data) {
      setNodes([]);
      setLinks([]);
      return;
    }
    const nodeMap = new Map<string, Node>();
    const linkArr: Link[] = [];

    function ensureNode(id: string, label: string, type: Node['type']) {
      if (!nodeMap.has(id)) {
        nodeMap.set(id, {
          id,
          label,
          type,
          x: randRange(-300, 300),
          y: randRange(-200, 200),
          z: randRange(-200, 200),
          size: type === 'user' ? 18 : type === 'campaign' ? 14 : 10
        });
      }
      return nodeMap.get(id)!;
    }

    const campaigns = data?.campaign ?? {};
    for (const campaignName of Object.keys(campaigns)) {
      ensureNode(`campaign::${campaignName}`, campaignName, 'campaign');
      const usersForCampaign = campaigns[campaignName] ?? {};
      for (const username of Object.keys(usersForCampaign)) {
        const userId = `user::${username}`;
        ensureNode(userId, username, 'user');
        linkArr.push({ source: `campaign::${campaignName}`, target: userId });

        const hk = usersForCampaign[username]?.hatekeywords ?? [];
        for (const kw of hk) {
          const kwId = `kw::${kw}`;
          ensureNode(kwId, kw, 'keyword');
          linkArr.push({ source: userId, target: kwId });
        }
      }
    }

    const hatewords = data?.hatewords ?? {};
    for (const kw of Object.keys(hatewords)) {
      const kwId = `kw::${kw}`;
      ensureNode(kwId, kw, 'keyword');
      const users = hatewords[kw] ?? {};
      for (const username of Object.keys(users)) {
        const userId = `user::${username}`;
        ensureNode(userId, username, 'user');
        linkArr.push({ source: userId, target: kwId });
      }
    }

    const arr = Array.from(nodeMap.values());

    // naive repulsion to reduce overlap
    for (let iter = 0; iter < 30; iter++) {
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          const a = arr[i], b = arr[j];
          const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
          let dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
          const minDist = (a.size + b.size) * 8;
          if (dist < minDist) {
            const push = ((minDist - dist) / dist) * 0.5;
            a.x += dx * push; a.y += dy * push; a.z += dz * push;
            b.x -= dx * push; b.y -= dy * push; b.z -= dz * push;
          }
        }
      }
    }

    // finalize
    setNodes(arr);
    // dedupe links (undirected)
    const uniq = new Set<string>();
    const finalLinks: Link[] = [];
    for (const l of linkArr) {
      const key = [l.source, l.target].sort().join('::');
      if (!uniq.has(key)) { uniq.add(key); finalLinks.push(l); }
    }
    setLinks(finalLinks);
  }, [data]);

  // projection util
  const project = useCallback((n: Node, w: number, h: number) => {
    const radX = (angleX * Math.PI) / 180;
    const radY = (angleY * Math.PI) / 180;
    let x = n.x * Math.cos(radY) - n.z * Math.sin(radY);
    let z = n.x * Math.sin(radY) + n.z * Math.cos(radY);
    let y = n.y * Math.cos(radX) - z * Math.sin(radX);
    z = n.y * Math.sin(radX) + z * Math.cos(radX);

    const perspective = 800;
    const scale = perspective / (perspective - z);
    const screenX = w / 2 + x * scale;
    const screenY = h / 2 + y * scale;
    return { x: screenX, y: screenY, scale, z };
  }, [angleX, angleY]);

  // hover handlers (small hint only)
  function handleMouseEnter(id: string, e: React.MouseEvent) {
    setHover({ id, x: e.clientX, y: e.clientY });
  }
  function handleMouseLeave() {
    setHover(null);
  }

  // click/touch handlers: toggle selection reliably using pointerdown & closest
  function handleNodePointerDown(id: string, e: React.PointerEvent) {
    e.stopPropagation();
    // small delay to prevent drag-to-rotate from immediately toggling on mousedown during drag
    setSelectedId(curr => (curr === id ? null : id));
  }

  function handleContainerPointerDown(e: React.PointerEvent) {
    // if click/touch didn't originate inside a node element, clear selection
    const target = e.target as HTMLElement | null;
    if (!target) { setSelectedId(null); return; }
    const nodeEl = target.closest('[data-node-id]');
    if (!nodeEl) setSelectedId(null);
  }

  // projection size
  const width = 1000;
  const height = 600;

  // compute projections and render order (back-to-front)
  const projected = nodes.map(n => ({ n, p: project(n, width, height) }));
  // sort by depth ascending (far first) so nodes drawn later appear on top
  projected.sort((a, b) => (a.p.z - b.p.z));

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative"
      style={{ perspective: 900, userSelect: 'none' }}
      onPointerDown={handleContainerPointerDown}
    >
      {/* SVG overlay for links (pointer-events none so DOM hits go to nodes) */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full absolute inset-0 pointer-events-none"
      >
        <defs>
          <linearGradient id="lg" x1="0" x2="1">
            <stop offset="0%" stopColor="#0b1220" />
            <stop offset="100%" stopColor="#071422" />
          </linearGradient>
        </defs>

        {/* draw links using current nodes */}
        <g>
          {links.map((l, i) => {
            const sNode = nodes.find(n => n.id === l.source);
            const tNode = nodes.find(n => n.id === l.target);
            if (!sNode || !tNode) return null;
            const p1 = project(sNode, width, height);
            const p2 = project(tNode, width, height);
            const zAvg = (p1.z + p2.z) / 2;
            const strokeW = Math.max(0.5, 2 * (1 / (1 + Math.abs(zAvg / 400))));
            const opacity = Math.max(0.10, 1 - Math.min(0.9, Math.abs(zAvg) / 600));
            return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="rgba(124,58,237,0.16)" strokeWidth={strokeW} style={{ mixBlendMode: 'screen', opacity }} />;
          })}
        </g>
      </svg>

      {/* nodes as DOM elements positioned absolutely; we render back-to-front */}
      <div className="absolute inset-0">
        {projected.map(({ n, p }) => {
          const color = n.type === 'user' ? '#06b6d4' : n.type === 'campaign' ? '#f97316' : '#ef4444';
          const isSelected = selectedId === n.id;
          const sizePx = Math.max(8, n.size);
          // center the element at projected point
          const left = p.x - sizePx / 2;
          const top = p.y - sizePx / 2;
          const scale = p.scale;
          const displayLabel = isSelected; // shown only when selected

          return (
            <div
              key={n.id}
              data-node-id={n.id}
              style={{
                position: 'absolute',
                left,
                top,
                width: 0,
                height: 0,
                transform: `scale(${scale})`,
                transformOrigin: 'center center',
                pointerEvents: 'auto'
              }}
            >
              {/* larger invisible hit target for reliable clicks/taps */}
              <div
                onPointerDown={(e) => handleNodePointerDown(n.id, e)}
                onMouseEnter={(e) => handleMouseEnter(n.id, e)}
                onMouseLeave={handleMouseLeave}
                onTouchStart={(e) => { /* do nothing extra but keep touch responsive */ }}
                role="button"
                aria-label={n.label}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(curr => (curr === n.id ? null : n.id)); } }}
                style={{
                  width: Math.max(22, sizePx * 1.6),
                  height: Math.max(22, sizePx * 1.6),
                  marginLeft: -(Math.max(22, sizePx * 1.6) / 2 - sizePx / 2),
                  marginTop: -(Math.max(22, sizePx * 1.6) / 2 - sizePx / 2),
                  borderRadius: 9999,
                  background: 'transparent',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  pointerEvents: 'auto'
                }}
              >
                {/* visible dot */}
                <div
                  style={{
                    width: sizePx,
                    height: sizePx,
                    borderRadius: 999,
                    background: color,
                    boxShadow: isSelected ? '0 12px 34px rgba(2,6,23,0.85)' : '0 6px 20px rgba(2,6,23,0.6)',
                    border: isSelected ? '2px solid rgba(255,255,255,0.08)' : '1px solid rgba(255,255,255,0.04)',
                    transform: isSelected ? 'scale(1.15)' : 'scale(1)',
                    transition: 'transform 120ms ease, box-shadow 120ms ease'
                  }}
                />
                {/* label (only when selected) */}
                {displayLabel && (
                  <div style={{ marginLeft: 8, pointerEvents: 'none', transform: `scale(${1 / Math.max(1, scale)})` }}>
                    <div className="bg-zinc-900/95 border border-zinc-700 text-xs text-zinc-200 p-2 rounded-md whitespace-nowrap" style={{ transformOrigin: 'left center' }}>
                      <strong className="text-white">{n.label}</strong>
                      <div className="text-xs text-zinc-400">{n.type}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* hover tooltip - hint only */}
      {hover && !selectedId && (
        <div style={{ position: 'fixed', left: hover.x + 12, top: hover.y + 12, zIndex: 60, pointerEvents: 'none' }}>
          <div className="bg-zinc-900/95 border border-zinc-700 text-xs text-zinc-200 p-2 rounded-md max-w-xs">
            <div className="font-semibold text-white">Click to reveal</div>
            <div className="text-xs text-zinc-400 mt-1">Click/tap the dot to show the name</div>
          </div>
        </div>
      )}
    </div>
  );
}
