// client/src/services/api.ts
import axios from 'axios';
import type { ApiPost, Post, FlaggedType, Engagement, RawCampaignsResponse, CampaignItem } from '../types';
import { buildApiUrl } from './analytics';

/* -------------- POSTS API (normalize) -------------- */

// Use env override if provided; these are resolved at request time via buildApiUrl
const API_URL = import.meta.env.VITE_API_URL ?? '/api/posts';
const CAMPAIGNS_API = import.meta.env.VITE_CAMPAIGNS_API ?? '/api/campaigns';

/* parseNumberLike, extractTopicsFromApi, normalizeApiPost (unchanged but defensive) */
function parseNumberLike(v: any, fallback = 0): number {
  if (v == null) return fallback;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    // allow both "1,234" and "1.234" type strings; strip non-number chars
    const cleaned = v.replace(/,/g, '.').replace(/[^\d.-]+/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function extractTopicsFromApi(api: ApiPost): string[] {
  const ft = api.flaggedtype ?? ({} as any);
  const arr: string[] = [];
  const push = (s: any) => {
    if (s == null) return;
    if (Array.isArray(s)) {
      for (const x of s) {
        const t = String(x).trim();
        if (t && !arr.includes(t)) arr.push(t);
      }
    } else {
      const t = String(s).trim();
      if (t && !arr.includes(t)) arr.push(t);
    }
  };
  push(ft.topicscovered);
  push(ft.keywordsDiscovered);
  push(ft.keywords);
  push(ft.keywords_found);
  push((ft as any).keywordsFound);

  const possible = ft.keywords_string ?? ft.keywordsText ?? (ft as any).keywords_text;
  if (!arr.length && typeof possible === 'string' && possible.trim()) {
    const parts = possible.split(/[,;|]/).map(s => s.trim()).filter(Boolean);
    for (const p of parts) if (!arr.includes(p)) arr.push(p);
  }
  return arr;
}

export function normalizeApiPost(api: ApiPost): Post {
  const ft = api.flaggedtype ?? ({} as any);

  const engageScore = parseNumberLike(ft['Engage score'] ?? ft.engageScore ?? ft['engage_score'] ?? 0, 0);
  const hatedScore = parseNumberLike(ft['Hated score'] ?? ft.hatedScore ?? ft['hated_score'] ?? 0, 0);
  const negativeScore = parseNumberLike(ft['Negative score'] ?? ft.negativeScore ?? ft['negative_score'] ?? 0, 0);

  const flaggedscore = parseNumberLike(ft.flaggedscore ?? ft['flaggedscore'] ?? ft.confidence_score ?? hatedScore, hatedScore);

  const topics = extractTopicsFromApi(api);

  const engagementRaw = api.engagement ?? (api as any).engage ?? null;
  const engagement: Engagement = {
    total: parseNumberLike(engagementRaw?.tengagement ?? engagementRaw?.total ?? 0, 0),
    retweets: parseNumberLike(engagementRaw?.tretweets ?? engagementRaw?.retweets ?? 0, 0),
    likes: parseNumberLike(engagementRaw?.tlikes ?? engagementRaw?.likes ?? 0, 0),
    comments: parseNumberLike(engagementRaw?.tcomments ?? engagementRaw?.comments ?? 0, 0),
  };

  const flagged: FlaggedType = {
    category: String(ft.category ?? ft['category'] ?? 'unknown'),
    reasonflagged: String(ft.reasonflagged ?? ft.reason ?? ft['reason'] ?? ft.note ?? '') || '',
    topicscovered: topics,
    flaggedscore,
    engageScore,
    hatedScore,
    negativeScore,
    raw: ft
  };

  const post: Post = {
    tid: String(api.tid ?? api.tweet_id ?? api.id ?? 'unknown'),
    tusername: String(api.tusername ?? api.username ?? api.handle ?? ''),
    location: api.location ?? api.tlocation ?? '',
    received_at: Number(api.received_at ?? api.receivedAt ?? Date.now()),
    flaggedtype: flagged,
    impact: { description: String(api.impact?.description ?? '') },
    engagement,
    campaign: api.campaign,
    raw: api
  };

  return post;
}

/**
 * Fetch posts from the configured API_URL.
 * Resolves API_URL via buildApiUrl() to respect VITE_API_BASE and proxy settings.
 */
export async function fetchApiPosts(): Promise<Post[]> {
  try {
    const resolvedUrl = await buildApiUrl(API_URL);
    const res = await fetch(resolvedUrl, { method: 'GET', headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('API fetch failed: ' + res.status + ' ' + res.statusText);
    const data = await res.json();
    let rawArr: any[] = [];
    if (Array.isArray(data)) rawArr = data;
    else if (Array.isArray((data as any).posts)) rawArr = (data as any).posts;
    else if (Array.isArray((data as any).data)) rawArr = (data as any).data;
    else rawArr = [data];

    // normalize defensively; filter out non-objects
    const mapped = rawArr.filter(Boolean).filter(i => typeof i === 'object').map(normalizeApiPost);
    return mapped;
  } catch (err) {
    console.error('fetchApiPosts error', err);
    return [];
  }
}

export { normalizeApiPost as normalize };

/* -------------- CAMPAIGNS API -------------- */

/**
 * Fetch campaigns (proxy via server recommended).
 * Uses axios with timeout and resolves URL via buildApiUrl()
 */
export async function fetchCampaigns(): Promise<CampaignItem[]> {
  try {
    const resolved = await buildApiUrl(CAMPAIGNS_API);
    const resp = await axios.get<CampaignItem[] | any>(resolved, { timeout: 20000, headers: { Accept: 'application/json' } });
    const data = resp.data ?? [];

    // Server may return { ok: true, data: [...] } or just an array
    if (Array.isArray(data)) return data as CampaignItem[];
    if (Array.isArray((data as any).campaigns)) return (data as any).campaigns;
    if (Array.isArray((data as any).data)) return (data as any).data;
    // If it's an object keyed by topics (legacy), try to flatten similar to server behavior
    if (data && typeof data === 'object') {
      const out: CampaignItem[] = [];
      for (const topicKey of Object.keys(data)) {
        const inner = data[topicKey] ?? {};
        for (const nameKey of Object.keys(inner)) {
          const entry = inner[nameKey] ?? {};
          const examplesRaw = entry.tdescription ?? entry.examples ?? [];
          const examples = Array.isArray(examplesRaw)
            ? examplesRaw.map(String).filter(Boolean)
            : (typeof examplesRaw === 'string' ? [examplesRaw] : []);
          out.push({
            id: `${topicKey}__${nameKey}`,
            topic: topicKey,
            name: nameKey,
            label: String(entry.label ?? 'unknown'),
            examples,
            raw: entry
          } as CampaignItem);
        }
      }
      out.sort((a, b) => (a.topic || '').localeCompare(b.topic || '') || (a.name || '').localeCompare(b.name || ''));
      return out;
    }

    return [];
  } catch (err: any) {
    console.error('fetchCampaigns error', err?.message ?? err);
    return [];
  }
}
