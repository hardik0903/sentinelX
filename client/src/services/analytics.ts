// client/src/services/analytics.ts
import axios from 'axios';

/**
 * Helper to build an API url:
 * - If path is absolute (http/https) -> return as-is
 * - If VITE_API_BASE provided and path starts with /api -> prefer VITE_API_BASE
 * - Otherwise return path (relative)
 */
export async function buildApiUrl(path: string) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;

  const base = (import.meta.env.VITE_API_BASE as string) ?? '';
  if (path.startsWith('/api') && base) {
    // user might have provided base with /api already
    if (base.endsWith('/api')) {
      const trimmed = base.replace(/\/api$/, '');
      return trimmed + path;
    }
    if (base.includes('/api')) return base + path.replace(/^\/api/, '');
    return (base.replace(/\/$/, '') + path);
  }
  return path;
}

/** Generic JSON fetch wrapper using axios for better error info */
async function jsonGet(url: string) {
  try {
    const r = await axios.get(url, { timeout: 20000, headers: { Accept: 'application/json' } });
    return r.data;
  } catch (e) {
    // preserve caller-friendly behaviour
    console.warn('analytics jsonGet error', url, e);
    throw e;
  }
}

/* ---------- Endpoints (frontend uses VITE_* envs which may point to server-proxied /api paths) ---------- */

export async function fetchLeaderboard() {
  const api = (import.meta.env.VITE_LEADERBOARD_API as string) ?? '/api/metrics/leaderboard';
  const url = await buildApiUrl(api);
  try {
    const data = await jsonGet(url);
    // expecting object mapping username -> score
    return data;
  } catch (e) {
    console.warn('analytics fetchLeaderboard error', e);
    return null;
  }
}

export async function fetchTrending() {
  const api = (import.meta.env.VITE_TRENDING_API as string) ?? '/api/metrics/trending';
  const url = await buildApiUrl(api);
  try {
    const data = await jsonGet(url);
    return data;
  } catch (e) {
    console.warn('analytics fetchTrending error', e);
    return null;
  }
}

export async function fetchNetworkGraph() {
  const api = (import.meta.env.VITE_NETWORK_API as string) ?? '/api/metrics/network_graph';
  const url = await buildApiUrl(api);
  try {
    const data = await jsonGet(url);
    return data;
  } catch (e) {
    console.warn('analytics fetchNetworkGraph error', e);
    return null;
  }
}

export async function fetchMostViral() {
  const api = (import.meta.env.VITE_MOST_VIRAL_API as string) ?? '/api/metrics/most_viral';
  const url = await buildApiUrl(api);
  try {
    const data = await jsonGet(url);
    return data;
  } catch (e) {
    console.warn('analytics fetchMostViral error', e);
    return null;
  }
}

export async function fetchMostHated() {
  const api = (import.meta.env.VITE_MOST_HATED_API as string) ?? '/api/metrics/most_hated';
  const url = await buildApiUrl(api);
  try {
    const data = await jsonGet(url);
    return data;
  } catch (e) {
    console.warn('analytics fetchMostHated error', e);
    return null;
  }
}

export async function fetchNewKeywords() {
  const api = (import.meta.env.VITE_NEW_KEYWORDS_API as string) ?? '/api/metrics/new_keywords';
  const url = await buildApiUrl(api);
  try {
    const data = await jsonGet(url);
    return data;
  } catch (e) {
    console.warn('analytics fetchNewKeywords error', e);
    return null;
  }
}

export default {
  fetchLeaderboard,
  fetchTrending,
  fetchNetworkGraph,
  fetchMostViral,
  fetchMostHated,
  fetchNewKeywords,
};
