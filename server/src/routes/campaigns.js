// server/src/routes/campaigns.js
import express from 'express';
import axios from 'axios';

const router = express.Router();

// If you want to override, set EXTERNAL_CAMPAIGNS_URL in server/.env
const CAMPAIGNS_URL = process.env.EXTERNAL_CAMPAIGNS_URL || 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/campaigns';

// short cache to avoid hammering the external API during development
let _cache = null;
let _cacheAt = 0;
const CACHE_TTL_MS = Number(process.env.CAMPAIGNS_CACHE_TTL_MS || 10_000); // default 10s

router.get('/', async (req, res) => {
  try {
    const now = Date.now();
    if (_cache && (now - _cacheAt) < CACHE_TTL_MS) {
      return res.json(_cache);
    }

    const resp = await axios.get(CAMPAIGNS_URL, { timeout: 15000 });
    _cache = resp.data;
    _cacheAt = Date.now();
    return res.json(_cache);
  } catch (err) {
    console.error('[campaigns] proxy error', err?.message ?? err);
    if (err?.response) {
      // Forward downstream status and snippet for easier debugging
      return res.status(err.response.status).json({
        ok: false,
        error: 'downstream_error',
        downstreamStatus: err.response.status,
        downstreamPreview: err.response.data,
      });
    }
    return res.status(500).json({ ok: false, error: 'proxy_failed' });
  }
});

export default router;
