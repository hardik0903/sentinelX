// server/src/server.js
// Defensive, robust server bootstrap for NarrativeX
import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import fs from 'fs';
import path from 'path';

dotenv.config();

/* ---------- Optional imports with graceful fallback ---------- */
let postsRouter = null;
let pushItem = null;
try {
  const postsModule = await import('./routes/posts.js');
  postsRouter = postsModule.default ?? null;
  pushItem = postsModule.pushItem ?? postsModule.pushPost ?? null;
} catch (e) {
  console.warn('[server] posts router not available (optional).', e?.message ?? e);
}

let keywordsRouter = null;
try {
  const mod = await import('./routes/keywords.js');
  keywordsRouter = mod.default ?? null;
} catch (e) {
  console.warn('[server] keywords router not available (optional).', e?.message ?? e);
}

let alertsRouter = null;
try {
  const mod = await import('./routes/alerts.js');
  alertsRouter = mod.default ?? null;
} catch (e) {
  console.warn('[server] alerts router not available (optional).', e?.message ?? e);
}

/* optional socket helper (createSocket, emitNewPost) */
let createSocket = null;
let emitNewPost = null;
try {
  const mod = await import('./socket.js');
  createSocket = mod.createSocket ?? null;
  emitNewPost = mod.emitNewPost ?? null;
} catch (e) {
  console.warn('[server] socket module not available (optional).', e?.message ?? e);
}

/* optional autoIngest */
let startAutoIngest = null;
let stopAutoIngest = null;
try {
  const mod = await import('./autoIngest.js');
  startAutoIngest = mod.startAutoIngest ?? null;
  stopAutoIngest = mod.stopAutoIngest ?? null;
} catch (e) {
  console.info('[server] autoIngest not present (optional).');
}

/* ---------- Config from env ---------- */
const PORT = Number(process.env.PORT || 5001);
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const EXTERNAL_API = process.env.EXTERNAL_API_URL ?? ''; // analyzer endpoint used by /api/search proxy
const EXTERNAL_CAMPAIGNS_URL = process.env.EXTERNAL_CAMPAIGNS_URL ?? process.env.VITE_CAMPAIGNS_API ?? 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/campaigns';
const EXTERNAL_GEO_URL = process.env.EXTERNAL_GEO_API ?? process.env.VITE_GEO_API ?? 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/location';
const EXTERNAL_NETWORK_URL = process.env.EXTERNAL_NETWORK_API ?? process.env.VITE_NETWORK_API ?? 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/network_graph';
const EXTERNAL_LEADERBOARD_URL = process.env.EXTERNAL_LEADERBOARD_API ?? process.env.VITE_LEADERBOARD_API ?? 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/leaderboard';

/* NEW external metric endpoints (can be overridden via env) */
const EXTERNAL_MOST_VIRAL_URL = process.env.EXTERNAL_MOST_VIRAL_API ?? process.env.VITE_MOST_VIRAL_API ?? 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/most_viral';
const EXTERNAL_MOST_HATED_URL = process.env.EXTERNAL_MOST_HATED_API ?? process.env.VITE_MOST_HATED_API ?? 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/most_hated';
const EXTERNAL_NEW_KEYWORDS_URL = process.env.EXTERNAL_NEW_KEYWORDS_API ?? process.env.VITE_NEW_KEYWORDS_API ?? 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/new_keywords';
const EXTERNAL_TRENDING_URL = process.env.EXTERNAL_TRENDING_API ?? process.env.VITE_TRENDING_API ?? 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/trending';

const ANALYZER_API_KEY = process.env.ANALYZER_API_KEY ?? null;

let POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS ?? 0);
let POLL_METHOD = (process.env.EXTERNAL_API_METHOD || 'POST').toUpperCase();
const EXTERNAL_API_AUTO_BODY = (String(process.env.EXTERNAL_API_AUTO_BODY ?? 'true')).toLowerCase() === 'true';
const EXTERNAL_API_SINCE_KEY = process.env.EXTERNAL_API_SINCE_KEY || 'since';
const STORE_LIMIT = Number(process.env.STORE_LIMIT ?? 1000);
const POLL_BACKOFF_MAX_MS = Number(process.env.POLL_BACKOFF_MAX_MS ?? 60000);
const EXTERNAL_API_BODY_FILE = process.env.EXTERNAL_API_BODY_FILE ?? null;
const EXTERNAL_API_BODY = process.env.EXTERNAL_API_BODY ?? null;
const INGEST_SOURCE = (process.env.INGEST_SOURCE || '').trim();

/* ---------- small helpers ---------- */
function previewError(err, max = 500) {
  try {
    if (!err) return String(err);
    if (typeof err === 'string') return err.slice(0, max);
    if (err instanceof Error && typeof err.stack === 'string') {
      return (err.message ? `${err.message} ` : '') + (err.stack.split('\n')[1] || '').slice(0, max);
    }
    if (typeof err.toString === 'function') {
      const s = err.toString();
      if (typeof s === 'string') return s.slice(0, max);
    }
    return JSON.stringify(err).slice(0, max);
  } catch (e) {
    try { return String(err).slice(0, max); } catch { return '[unserializable error]'; }
  }
}

function loadBodyFile() {
  if (!EXTERNAL_API_BODY_FILE) return null;
  try {
    const full = path.isAbsolute(EXTERNAL_API_BODY_FILE) ? EXTERNAL_API_BODY_FILE : path.resolve(process.cwd(), EXTERNAL_API_BODY_FILE);
    const content = fs.readFileSync(full, 'utf8').trim();
    if (!content) {
      console.warn('[poll] EXTERNAL_API_BODY_FILE exists but is empty:', full);
      return null;
    }
    return JSON.parse(content);
  } catch (e) {
    console.warn('[poll] failed to load EXTERNAL_API_BODY_FILE:', previewError(e));
    return null;
  }
}
function parseInlineBody() {
  if (!EXTERNAL_API_BODY) return null;
  try { return JSON.parse(EXTERNAL_API_BODY); } catch { return EXTERNAL_API_BODY; }
}

/* ---------- Express + CORS ---------- */
const app = express();

const corsOptions = {
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // allow server-to-server or curl
    if (CORS_ORIGIN === '*') return cb(null, true);
    const allowed = String(CORS_ORIGIN).split(',').map(s => s.trim()).filter(Boolean);
    if (allowed.includes(origin)) return cb(null, true);
    return cb(new Error('CORS origin denied'));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
  exposedHeaders: [
    'Content-Disposition',
    'X-Report-Fallback',
    'X-Downstream-Status',
    'X-Downstream-Content-Type',
    'X-Downstream-Body-Snippet',
    'X-Fallback-Type'
  ],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use((req, res, next) => {
  res.header(
    'Access-Control-Expose-Headers',
    'Content-Disposition, X-Report-Fallback, X-Downstream-Status, X-Downstream-Content-Type, X-Downstream-Body-Snippet, X-Fallback-Type'
  );
  next();
});
app.use(express.json({ limit: '5mb' }));

/* ---------- Mount routes (if present) ---------- */
if (postsRouter) app.use('/api/posts', postsRouter);
else {
  app.use('/api/posts', (req, res) => res.status(404).json({ ok: false, error: 'posts router not configured on server' }));
}
if (keywordsRouter) app.use('/api/keywords', keywordsRouter);
else app.use('/api/keywords', (req, res) => res.status(404).json({ ok: false, error: 'keywords router not configured' }));

if (alertsRouter) app.use('/api/alerts', alertsRouter);
else app.use('/api/alerts', (req, res) => res.status(404).json({ ok: false, error: 'alerts router not configured' }));

/* ---------- /api/campaigns proxy & flatten (always returns array) ---------- */
let campaignsCache = null;
let campaignsCacheAt = 0;
const CAMPAIGNS_CACHE_TTL_MS = Number(process.env.CAMPAIGNS_CACHE_TTL_MS ?? 10_000); // 10s default

app.get('/api/campaigns', async (req, res) => {
  try {
    const now = Date.now();
    if (campaignsCache && (now - campaignsCacheAt) < CAMPAIGNS_CACHE_TTL_MS) {
      return res.json(campaignsCache);
    }

    const r = await axios.get(EXTERNAL_CAMPAIGNS_URL, { timeout: 15000 });
    const raw = r.data ?? {};
    const out = [];
    for (const topicKey of Object.keys(raw)) {
      const inner = raw[topicKey] ?? {};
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
        });
      }
    }
    out.sort((a,b) => a.topic.localeCompare(b.topic) || a.name.localeCompare(b.name));

    campaignsCache = out;
    campaignsCacheAt = Date.now();
    return res.json(out);
  } catch (err) {
    console.error('[campaigns] proxy error', previewError(err));
    return res.json([]);
  }
});

/* ---------- /api/metrics/location proxy (returns object mapping or empty object on failure) ---------- */
let geoCache = null;
let geoCacheAt = 0;
const GEO_CACHE_TTL_MS = Number(process.env.GEO_CACHE_TTL_MS ?? 10_000); // 10s default

app.get('/api/metrics/location', async (req, res) => {
  try {
    const now = Date.now();
    if (geoCache && (now - geoCacheAt) < GEO_CACHE_TTL_MS) {
      return res.json(geoCache);
    }

    if (!EXTERNAL_GEO_URL) {
      console.warn('[metrics] EXTERNAL_GEO_URL not configured');
      return res.json({});
    }

    const r = await axios.get(EXTERNAL_GEO_URL, { timeout: 15000 });
    const payload = r.data ?? {};
    if (payload && typeof payload === 'object') {
      geoCache = payload;
      geoCacheAt = Date.now();
      return res.json(payload);
    }
    return res.json({});
  } catch (err) {
    console.warn('[metrics] proxy fetch failed', previewError(err));
    return res.json({});
  }
});

/* ---------- /api/metrics/network_graph proxy (returns object or empty object) ---------- */
let networkCache = null;
let networkCacheAt = 0;
const NETWORK_CACHE_TTL_MS = Number(process.env.NETWORK_CACHE_TTL_MS ?? 10_000);

app.get('/api/metrics/network_graph', async (req, res) => {
  try {
    const now = Date.now();
    if (networkCache && (now - networkCacheAt) < NETWORK_CACHE_TTL_MS) {
      return res.json(networkCache);
    }

    if (!EXTERNAL_NETWORK_URL) {
      console.warn('[metrics] EXTERNAL_NETWORK_URL not configured');
      return res.json({});
    }

    const r = await axios.get(EXTERNAL_NETWORK_URL, { timeout: 15000 });
    const payload = r.data ?? {};
    if (payload && typeof payload === 'object') {
      networkCache = payload;
      networkCacheAt = Date.now();
      return res.json(payload);
    }
    return res.json({});
  } catch (err) {
    console.warn('[metrics network_graph] proxy fetch failed', previewError(err));
    return res.json({});
  }
});

/* ---------- /api/metrics/leaderboard proxy (returns object or empty object) ---------- */
let leaderboardCache = null;
let leaderboardCacheAt = 0;
const LEADERBOARD_CACHE_TTL_MS = Number(process.env.LEADERBOARD_CACHE_TTL_MS ?? 10_000);

app.get('/api/metrics/leaderboard', async (req, res) => {
  try {
    const now = Date.now();
    if (leaderboardCache && (now - leaderboardCacheAt) < LEADERBOARD_CACHE_TTL_MS) {
      return res.json(leaderboardCache);
    }

    if (!EXTERNAL_LEADERBOARD_URL) {
      console.warn('[metrics] EXTERNAL_LEADERBOARD_URL not configured');
      return res.json({});
    }

    const r = await axios.get(EXTERNAL_LEADERBOARD_URL, { timeout: 15000 });
    const payload = r.data ?? {};
    if (payload && typeof payload === 'object') {
      leaderboardCache = payload;
      leaderboardCacheAt = Date.now();
      return res.json(payload);
    }
    return res.json({});
  } catch (err) {
    console.warn('[metrics leaderboard] proxy fetch failed', previewError(err));
    return res.json({});
  }
});

/* ---------- NEW: /api/metrics/most_viral proxy ---------- */
let mostViralCache = null;
let mostViralCacheAt = 0;
const MOST_VIRAL_CACHE_TTL_MS = Number(process.env.MOST_VIRAL_CACHE_TTL_MS ?? 10_000);

app.get('/api/metrics/most_viral', async (req, res) => {
  try {
    const now = Date.now();
    if (mostViralCache && (now - mostViralCacheAt) < MOST_VIRAL_CACHE_TTL_MS) {
      return res.json(mostViralCache);
    }

    if (!EXTERNAL_MOST_VIRAL_URL) {
      console.warn('[metrics] EXTERNAL_MOST_VIRAL_URL not configured');
      return res.json({});
    }

    const r = await axios.get(EXTERNAL_MOST_VIRAL_URL, { timeout: 15000 });
    const payload = r.data ?? {};
    if (payload && typeof payload === 'object') {
      mostViralCache = payload;
      mostViralCacheAt = Date.now();
      return res.json(payload);
    }
    return res.json({});
  } catch (err) {
    console.warn('[metrics most_viral] proxy fetch failed', previewError(err));
    return res.json({});
  }
});

/* ---------- NEW: /api/metrics/most_hated proxy ---------- */
let mostHatedCache = null;
let mostHatedCacheAt = 0;
const MOST_HATED_CACHE_TTL_MS = Number(process.env.MOST_HATED_CACHE_TTL_MS ?? 10_000);

app.get('/api/metrics/most_hated', async (req, res) => {
  try {
    const now = Date.now();
    if (mostHatedCache && (now - mostHatedCacheAt) < MOST_HATED_CACHE_TTL_MS) {
      return res.json(mostHatedCache);
    }

    if (!EXTERNAL_MOST_HATED_URL) {
      console.warn('[metrics] EXTERNAL_MOST_HATED_URL not configured');
      return res.json([]);
    }

    const r = await axios.get(EXTERNAL_MOST_HATED_URL, { timeout: 15000 });
    const payload = r.data ?? [];
    if (payload && (Array.isArray(payload) || typeof payload === 'object')) {
      mostHatedCache = payload;
      mostHatedCacheAt = Date.now();
      return res.json(payload);
    }
    return res.json([]);
  } catch (err) {
    console.warn('[metrics most_hated] proxy fetch failed', previewError(err));
    return res.json([]);
  }
});

/* ---------- NEW: /api/metrics/new_keywords proxy ---------- */
let newKeywordsCache = null;
let newKeywordsCacheAt = 0;
const NEW_KEYWORDS_CACHE_TTL_MS = Number(process.env.NEW_KEYWORDS_CACHE_TTL_MS ?? 10_000);

app.get('/api/metrics/new_keywords', async (req, res) => {
  try {
    const now = Date.now();
    if (newKeywordsCache && (now - newKeywordsCacheAt) < NEW_KEYWORDS_CACHE_TTL_MS) {
      return res.json(newKeywordsCache);
    }

    if (!EXTERNAL_NEW_KEYWORDS_URL) {
      console.warn('[metrics] EXTERNAL_NEW_KEYWORDS_URL not configured');
      return res.json([]);
    }

    const r = await axios.get(EXTERNAL_NEW_KEYWORDS_URL, { timeout: 15000 });
    const payload = r.data ?? [];
    if (payload && Array.isArray(payload)) {
      newKeywordsCache = payload;
      newKeywordsCacheAt = Date.now();
      return res.json(payload);
    }
    return res.json([]);
  } catch (err) {
    console.warn('[metrics new_keywords] proxy fetch failed', previewError(err));
    return res.json([]);
  }
});

/* ---------- NEW: /api/metrics/trending proxy (hate keywords) ---------- */
let trendingCache = null;
let trendingCacheAt = 0;
const TRENDING_CACHE_TTL_MS = Number(process.env.TRENDING_CACHE_TTL_MS ?? 10_000);

app.get('/api/metrics/trending', async (req, res) => {
  try {
    const now = Date.now();
    if (trendingCache && (now - trendingCacheAt) < TRENDING_CACHE_TTL_MS) {
      return res.json(trendingCache);
    }

    if (!EXTERNAL_TRENDING_URL) {
      console.warn('[metrics] EXTERNAL_TRENDING_URL not configured');
      return res.json({});
    }

    const r = await axios.get(EXTERNAL_TRENDING_URL, { timeout: 15000 });
    const payload = r.data ?? {};
    if (payload && typeof payload === 'object') {
      trendingCache = payload;
      trendingCacheAt = Date.now();
      return res.json(payload);
    }
    return res.json({});
  } catch (err) {
    console.warn('[metrics trending] proxy fetch failed', previewError(err));
    return res.json({});
  }
});

/* ---------- NEW: /api/search proxy to analyzer (POST & GET) ---------- */
/*
  This route proxies client analysis requests to the configured analyzer EXTERNAL_API.
  - If EXTERNAL_API is not set, returns helpful error.
  - Tries multiple payload shapes (including tdescription + metadata) to handle schema mismatches.
  - Forwards ANALYZER_API_KEY as Authorization Bearer if present in server env.
*/
app.post('/api/search', async (req, res) => {
  try {
    if (!EXTERNAL_API) {
      console.warn('[search] EXTERNAL_API_URL not configured on server');
      return res.status(500).json({
        ok: false,
        error: 'Analyzer not configured on server. Set EXTERNAL_API_URL in server env to the analyzer endpoint (e.g. https://analyzer.example.com/endpoint).'
      });
    }

    const timeoutMs = 20000;
    const tried = [];

    // gather helpful defaults from incoming body
    const incoming = req.body ?? {};
    const baseText = incoming.tdescription ?? incoming.text ?? incoming.q ?? incoming.query ?? '';
    const baseUsername = incoming.tusername ?? incoming.username ?? incoming.user ?? '';
    const baseLocation = incoming.tlocation ?? incoming.location ?? '';
    const baseTid = incoming.tid ?? incoming.id ?? `client-${Date.now()}`;

    // Candidate bodies to try (ordered). Put the most-likely shapes first.
    const candidates = [];

    // 1) the original client payload (as-is)
    candidates.push(incoming);

    // 2) the typical analyzer shape you shared (tdescription + optional metadata)
    candidates.push({
      tid: baseTid,
      ...(baseUsername ? { tusername: baseUsername } : {}),
      ...(baseLocation ? { tlocation: baseLocation } : {}),
      tdescription: baseText
    });

    // 3) plain text + metadata
    candidates.push({
      tid: baseTid,
      ...(baseUsername ? { tusername: baseUsername } : {}),
      ...(baseLocation ? { tlocation: baseLocation } : {}),
      text: baseText
    });

    // 4) q / query forms
    candidates.push({
      tid: baseTid,
      ...(baseUsername ? { tusername: baseUsername } : {}),
      ...(baseLocation ? { tlocation: baseLocation } : {}),
      q: baseText
    });
    candidates.push({
      tid: baseTid,
      ...(baseUsername ? { tusername: baseUsername } : {}),
      ...(baseLocation ? { tlocation: baseLocation } : {}),
      query: baseText
    });

    // 5) documents / tweets style (common analyzer shapes)
    if (baseText) {
      candidates.push({ documents: [{ id: '1', text: baseText, ...(baseUsername ? { tusername: baseUsername } : {}) }] });
      candidates.push({ tweets: [{ id: '1', text: baseText, ...(baseUsername ? { tusername: baseUsername } : {}), ...(baseLocation ? { tlocation: baseLocation } : {}) }] });
      candidates.push({ input: baseText });
    }

    // Clean candidate list: remove empty / duplicate bodies
    const normalized = [];
    const seenSignatures = new Set();
    for (const c of candidates) {
      if (!c || (typeof c === 'object' && Object.keys(c).length === 0)) continue;
      // signature for dedupe (keys + small sample)
      const sig = `${Object.keys(c).sort().join(',')}:${JSON.stringify(Object.keys(c).length ? c[Object.keys(c)[0]] : '')}`;
      if (seenSignatures.has(sig)) continue;
      seenSignatures.add(sig);
      normalized.push(c);
    }

    let lastErr = null;
    for (const bodyToTry of normalized) {
      tried.push(Object.keys(bodyToTry).join(',') || 'body');
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (ANALYZER_API_KEY) headers['Authorization'] = `Bearer ${ANALYZER_API_KEY}`;

        const upstream = await axios.post(EXTERNAL_API, bodyToTry, { timeout: timeoutMs, headers });
        const payload = upstream.data ?? {};
        // success — normalize to ok:true
        return res.json({ ok: true, data: payload, used: Object.keys(bodyToTry) });
      } catch (err) {
        lastErr = err;
        const status = err?.response?.status ?? null;
        const upstreamData = err?.response?.data ?? null;
        // Build a textual preview
        let preview = null;
        try {
          if (upstreamData) preview = typeof upstreamData === 'string' ? upstreamData : JSON.stringify(upstreamData);
          else preview = previewError(err);
        } catch (e) {
          preview = previewError(err);
        }

        // If the analyzer indicated missing required keys (commonly returned by the analyzer),
        // continue to try other shapes. Otherwise break and surface the real error.
        const low = String(preview || '').toLowerCase();
        const isMissingKeys = low.includes('missing required keys') || low.includes('missing keys') || low.includes('missing required');
        if (!isMissingKeys && status && status !== 400 && status !== 502) {
          // non-missing-keys error (e.g. auth, server error) — stop trying further shapes
          console.warn('[search] upstream rejected with non-missing-keys error, stopping attempts:', { status, preview });
          break;
        }
        // else continue loop and try next candidate
        console.warn('[search] analyzer rejected payload shape (will try next). preview:', preview?.slice?.(0,400));
        // small delay could be added if desired
      }
    }

    // None of the shapes succeeded
    let details = null;
    try {
      details = lastErr?.response?.data ?? lastErr?.message ?? previewError(lastErr);
    } catch (e) {
      details = previewError(lastErr);
    }
    console.warn('[search] analyzer proxy final failure', { tried, details: String(details).slice(0,1000) });
    return res.status(502).json({
      ok: false,
      error: 'Analyzer proxy error',
      upstreamStatus: lastErr?.response?.status ?? null,
      upstreamPreview: typeof details === 'string' ? details.slice(0,2000) : JSON.stringify(details).slice(0,2000),
      tried
    });

  } catch (err) {
    // fallback to original behavior if something unexpected happens
    const preview = previewError(err);
    console.error('[search] unexpected error', preview);
    return res.status(500).json({ ok: false, error: 'server_error', details: preview });
  }
});

app.get('/api/search', async (req, res) => {
  try {
    if (!EXTERNAL_API) {
      console.warn('[search:get] EXTERNAL_API_URL not configured on server');
      return res.status(500).json({
        ok: false,
        error: 'Analyzer not configured on server. Set EXTERNAL_API_URL in server env to the analyzer endpoint.'
      });
    }

    const method = (POLL_METHOD || 'POST').toUpperCase();
    const timeoutMs = 20000;
    let upstream;

    console.log(`[search:get] forwarding request to ${EXTERNAL_API} method=${method}`);

    if (method === 'GET') {
      upstream = await axios.get(EXTERNAL_API, { params: req.query ?? {}, timeout: timeoutMs });
    } else {
      // forward query params as POST body
      upstream = await axios.post(EXTERNAL_API, req.query ?? {}, { timeout: timeoutMs, headers: { 'Content-Type': 'application/json' } });
    }

    const payload = upstream.data ?? {};
    return res.json({ ok: true, data: payload });
  } catch (err) {
    const status = err?.response?.status ?? null;
    const upstreamData = err?.response?.data ?? null;

    if (status === 404) {
      console.warn('[search:get] analyzer returned 404 when contacting EXTERNAL_API:', EXTERNAL_API);
      return res.status(502).json({
        ok: false,
        error: 'Analyzer endpoint not found (HTTP 404). Check server EXTERNAL_API_URL and path.'
      });
    }

    let details = null;
    try {
      if (upstreamData) {
        if (typeof upstreamData === 'string') details = upstreamData.slice(0, 1000);
        else details = JSON.stringify(upstreamData).slice(0, 1000);
      } else {
        details = previewError(err);
      }
    } catch (e) {
      details = previewError(err);
    }

    console.warn('[search:get] analyzer proxy error', details);
    return res.status(502).json({
      ok: false,
      error: 'Analyzer proxy error',
      upstreamStatus: status,
      upstreamPreview: details
    });
  }
});

/* ---------- create server + optional socket ---------- */
const server = http.createServer(app);
let io = null;
if (createSocket) {
  try {
    io = createSocket(server, CORS_ORIGIN);
    console.info('[server] socket layer created via provided socket.js createSocket.');
  } catch (e) {
    console.warn('[server] createSocket failed:', previewError(e));
    io = null;
  }
} else {
  // Try to create a minimal socket.io fallback if socket.js not provided
  try {
    // dynamic import so this remains optional
    const { Server: IOServer } = await import('socket.io');
    io = new IOServer(server, {
      cors: {
        origin: CORS_ORIGIN === '*' ? '*' : String(CORS_ORIGIN).split(',').map(s => s.trim()),
        methods: ['GET', 'POST']
      }
    });
    io.on('connection', (socket) => {
      console.log('[socket.io] client connected', socket.id);
      socket.on('disconnect', (reason) => {
        console.log('[socket.io] client disconnected', socket.id, reason);
      });
    });
    console.info('[server] socket.io fallback started (optional).');
  } catch (e) {
    console.info('[server] socket layer disabled (socket.js not provided and socket.io not installed).');
    io = null;
  }
}

/* ---------- event emitter used elsewhere ---------- */
app.on('post:new', (raw, normalized) => {
  try {
    if (emitNewPost && io) {
      emitNewPost(io, raw, normalized);
      console.log('[event] post:new emitted', normalized?.tid ?? '(no tid)');
    } else if (io) {
      // Basic fallback emitter: broadcast a small event
      try {
        io.emit('post:new', { raw, normalized });
        console.log('[event] post:new broadcast (fallback)', normalized?.tid ?? '(no tid)');
      } catch (e) { /* ignore */ }
    } else {
      console.log('[event] post:new (no socket) -', normalized?.tid ?? raw?.tid ?? '(no tid)');
    }
  } catch (e) {
    console.error('emit error', previewError(e));
  }
});

/* ---------- Poller state (in-memory runtime config) ---------- */
let pollTimer = null;
let consecutiveErrors = 0;
let backoffInterval = POLL_INTERVAL_MS || 0;
let lastFetchMs = 0;
const seenIds = new Set();
let runtimePollBody = loadBodyFile() ?? parseInlineBody() ?? null;
let pollSuspended = false;

/* ---------- Admin endpoints ---------- */
app.post('/api/admin/poller/body', (req, res) => {
  try {
    const b = req.body;
    if (!b || typeof b !== 'object') return res.status(400).json({ ok: false, error: 'body must be JSON object' });
    runtimePollBody = Object.keys(b).length ? b : null;
    pollSuspended = false;
    restartPollerImmediate();
    return res.json({ ok: true, runtimePollBody });
  } catch (e) {
    console.error('admin set body error', previewError(e));
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/admin/poller/status', (req, res) => {
  return res.json({
    ok: true,
    configured: !!EXTERNAL_API,
    method: POLL_METHOD,
    interval_ms: POLL_INTERVAL_MS,
    auto_body: EXTERNAL_API_AUTO_BODY,
    runtime_body_configured: runtimePollBody != null,
    suspended: pollSuspended,
    lastFetchMs,
    consecutiveErrors,
    ingest_source: INGEST_SOURCE || null,
  });
});

/* ---------- Poller logic (incremental) ---------- */
function buildPollBody() {
  if (EXTERNAL_API_AUTO_BODY) {
    const sinceValue = lastFetchMs || Date.now();
    return { [EXTERNAL_API_SINCE_KEY]: sinceValue };
  }
  return runtimePollBody;
}

async function attemptGetFallbackOnce() {
  if (!EXTERNAL_API) return false;
  try {
    console.log('[poll] attempting GET fallback to', EXTERNAL_API);
    const r = await axios.get(EXTERNAL_API, { timeout: 10000 });
    if (r && r.data) {
      console.log('[poll] GET fallback returned data; switching poll method to GET');
      POLL_METHOD = 'GET';
      runtimePollBody = null;
      return true;
    }
  } catch (e) {
    console.warn('[poll] GET fallback failed:', previewError(e));
  }
  return false;
}

async function pollOnce() {
  if (!EXTERNAL_API || POLL_INTERVAL_MS <= 0 || pollSuspended) return;
  const bodyToSend = (POLL_METHOD === 'POST') ? (runtimePollBody ?? (EXTERNAL_API_AUTO_BODY ? buildPollBody() : null)) : null;
  if (POLL_METHOD === 'POST' && !EXTERNAL_API_AUTO_BODY && !runtimePollBody) {
    console.warn('[poll] POST configured but no body provided (runtime). Use POST /api/admin/poller/body to supply the body JSON.');
    return;
  }

  try {
    console.log(`[poll] requesting ${EXTERNAL_API} (method=${POLL_METHOD})`);
    let resp;
    if (POLL_METHOD === 'GET') {
      resp = await axios.get(EXTERNAL_API, { timeout: 15000, params: EXTERNAL_API_AUTO_BODY ? { [EXTERNAL_API_SINCE_KEY]: String(lastFetchMs || Date.now()) } : {} });
    } else {
      resp = await axios.post(EXTERNAL_API, bodyToSend ?? {}, { timeout: 15000 });
    }

    const payload = resp.data;
    const items = Array.isArray(payload) ? payload : [payload];

    let maxTs = lastFetchMs || 0;
    for (const item of items) {
      try {
        const id = String(item.tid ?? item.id ?? '');
        if (id && seenIds.has(id)) continue;

        try {
          if (pushItem) pushItem(item);
        } catch (e) {
          console.warn('[poll] pushItem failed:', previewError(e));
        }

        app.emit('post:new', item, item);
        console.log('[poll] new item emitted', item?.tid ?? id ?? '(no id)');

        if (id) {
          seenIds.add(id);
          if (seenIds.size > STORE_LIMIT * 5) seenIds.clear();
        }
        const recAt = Number(item.received_at ?? item.receivedAt ?? item.ts ?? item.timestamp ?? 0) || Date.now();
        if (recAt > maxTs) maxTs = recAt;
      } catch (inner) {
        console.warn('[poll] item processing error', previewError(inner));
      }
    }

    lastFetchMs = maxTs || Date.now();
    consecutiveErrors = 0;
    backoffInterval = POLL_INTERVAL_MS;
  } catch (err) {
    const status = err?.response?.status;
    const respData = err?.response?.data;
    let respPreview = '';
    try { respPreview = typeof respData === 'string' ? respData.slice(0, 1000) : JSON.stringify(respData).slice(0, 1000); } catch { respPreview = '[unserializable]'; }

    const errMsg = previewError(err, 500);
    if (status) {
      console.warn(`[poll] HTTP ${status} - ${errMsg.length > 300 ? errMsg.slice(0,300)+'...' : errMsg}`);
      if (respPreview) console.warn('[poll] response preview:', respPreview);
    } else {
      console.warn('[poll] error', errMsg);
    }
    if (err?.stack) console.debug(err.stack.split('\n').slice(0,8).join('\n'));

    const containsMissingKeys = typeof respPreview === 'string' && respPreview.toLowerCase().includes('missing required keys');
    consecutiveErrors += 1;

    if (containsMissingKeys) {
      console.warn('[poll] analyzer complains about missing keys. Taking remedial action.');
      const got = await attemptGetFallbackOnce();
      if (got) {
        consecutiveErrors = 0;
        backoffInterval = POLL_INTERVAL_MS;
        if (pollTimer) { clearInterval(pollTimer); pollTimer = setInterval(pollOnce, backoffInterval); }
        return;
      }
      pollSuspended = true;
      console.warn('[poll] Poller suspended due to missing required keys. Use the admin endpoint to provide the required POST body or switch to webhook mode.');
      return;
    }

    const multiplier = Math.min(2 ** Math.max(0, consecutiveErrors - 1), Math.ceil(POLL_BACKOFF_MAX_MS / Math.max(1, POLL_INTERVAL_MS)));
    backoffInterval = Math.min(POLL_BACKOFF_MAX_MS, POLL_INTERVAL_MS * multiplier);
    console.warn(`[poll] consecutiveErrors=${consecutiveErrors}, next poll in ${backoffInterval}ms`);
    if (pollTimer) { clearInterval(pollTimer); pollTimer = setInterval(pollOnce, backoffInterval); }
  }
}

/* start/resume/stop helpers */
function startPoller() {
  if (!EXTERNAL_API || POLL_INTERVAL_MS <= 0) {
    console.log('[poll] poller disabled (no EXTERNAL_API or POLL_INTERVAL_MS <= 0).');
    return;
  }
  pollSuspended = false;
  console.log(`[poll] Starting incremental poller -> ${EXTERNAL_API} every ${POLL_INTERVAL_MS}ms method=${POLL_METHOD}`);
  (async () => { await pollOnce(); if (!pollTimer) pollTimer = setInterval(pollOnce, POLL_INTERVAL_MS); })();
}

function stopPoller() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  pollSuspended = true;
  console.log('[poll] poller stopped/suspended');
}

function restartPollerImmediate() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  pollSuspended = false;
  (async () => { await pollOnce(); pollTimer = setInterval(pollOnce, POLL_INTERVAL_MS); })();
}

/* ---------- Decide automatic ingest or poller ---------- */
function startIngestionMode() {
  if (INGEST_SOURCE && startAutoIngest) {
    console.log(`[autoIngest] INGEST_SOURCE=${INGEST_SOURCE} detected — starting auto-ingest.`);
    stopPoller();
    try {
      startAutoIngest(pushItem, (raw, normalized) => {
        try { app.emit('post:new', raw, normalized); }
        catch (e) { console.warn('[server] autoIngest emit failed', previewError(e)); }
      });
    } catch (e) {
      console.warn('[autoIngest] failed to start:', previewError(e));
    }
  } else {
    console.log('[autoIngest] no INGEST_SOURCE configured — starting analyzer poller (if configured).');
    startPoller();
  }
}

/* health */
app.get('/', (req, res) => res.send('NarrativeX backend running'));

/* start server */
server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
  console.log(`[config] EXTERNAL_API=${EXTERNAL_API ? '[configured]' : '[none]'} POLL_INTERVAL_MS=${POLL_INTERVAL_MS} METHOD=${POLL_METHOD} AUTO_BODY=${EXTERNAL_API_AUTO_BODY} INGEST_SOURCE=${INGEST_SOURCE || '[none]'}`);
  startIngestionMode();
});

/* graceful shutdown */
function shutdown() {
  console.log('Shutting down server...');
  if (pollTimer) clearInterval(pollTimer);
  try { if (stopAutoIngest) stopAutoIngest(); } catch (e) { /* ignore */ }
  server.close(() => {
    try { if (io && typeof io.close === 'function') io.close(); } catch (e) {}
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
