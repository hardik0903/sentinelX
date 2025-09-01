// server/src/routes/search.js
import express from 'express';
import axios from 'axios';
import { externalToUiPost } from '../utils/normalize.js';
import { pushPost } from '../utils/store.js'; // optional: saves raw analyzer output if you have this store
import { pushItem } from './posts.js'; // if your posts route exports pushItem (used elsewhere)

const router = express.Router();
const ANALYZER_URL = process.env.EXTERNAL_API_URL || 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/analyze';

function preview(obj, max = 800) {
  try {
    if (!obj) return String(obj);
    if (typeof obj === 'string') return obj.slice(0, max);
    return JSON.stringify(obj).slice(0, max);
  } catch (e) {
    return String(obj).slice(0, max);
  }
}

// Build a conservative analyzer payload with required-looking keys
function buildBasePayload(userPayload = {}) {
  return {
    // canonical tweet-like keys analyzer expects (give defaults)
    tid: userPayload.tid ?? userPayload.id ?? `ui_${Date.now()}`,
    tusername: userPayload.tusername ?? userPayload.username ?? userPayload.user ?? '@unknown',
    tlocation: userPayload.tlocation ?? userPayload.location ?? userPayload.place ?? 'Unknown',
    tretweets: userPayload.tretweets ?? userPayload.retweets ?? userPayload.retweet_count ?? 0,
    tlikes: userPayload.tlikes ?? userPayload.likes ?? userPayload.favorite_count ?? 0,
    tcomments: userPayload.tcomments ?? userPayload.comments ?? userPayload.reply_count ?? 0,
    tdescription: userPayload.tdescription ?? userPayload.text ?? userPayload.description ?? ''
  };
}

async function tryPostToAnalyzer(body) {
  const resp = await axios.post(ANALYZER_URL, body, { timeout: 20000 });
  return resp.data;
}

router.post('/', async (req, res) => {
  const userPayload = req.body ?? {};

  // tdescription is required for meaningful analysis
  const text = userPayload.tdescription ?? userPayload.text ?? userPayload.description;
  if (!text || String(text).trim().length === 0) {
    return res.status(400).json({ ok: false, error: 'tdescription (tweet text) is required' });
  }

  const base = buildBasePayload(userPayload);

  // We'll try the base payload first, then try fallback shapes if analyzer complains about missing keys.
  const tried = [];
  try {
    tried.push(base);
    const analyzerResult = await tryPostToAnalyzer(base);

    // on success: persist & emit like other flows
    try {
      // push to store if available
      try { pushPost?.(analyzerResult); } catch {}
      try { pushItem?.(analyzerResult); } catch {}
      const normalized = externalToUiPost(analyzerResult);
      req.app.emit('post:new', analyzerResult, normalized);
    } catch (e) {
      console.warn('[search] store/emit non-fatal error', e?.message ?? e);
    }

    return res.json({ ok: true, data: analyzerResult });
  } catch (err) {
    // If analyzer returned a 400 with "Missing required keys", attempt fallback variants
    const status = err?.response?.status;
    const respData = err?.response?.data;
    const respPreview = preview(respData);

    console.warn(`[search] analyzer initial call failed: HTTP ${status ?? 'ERR'} preview: ${respPreview}`);

    // If analyzer specifically says missing required keys, try some common fallback shapes
    const missingKeysHint = typeof respPreview === 'string' && respPreview.toLowerCase().includes('missing required');

    const fallbackBodies = [
      // add plain text field names some analyzers expect
      { ...base, text: base.tdescription },
      { ...base, tweet: base.tdescription },
      { ...base, description: base.tdescription },
      { ...base, tweet_text: base.tdescription },
      // include username variants
      { ...base, username: base.tusername, user: base.tusername },
      // combine several common keys
      { tid: base.tid, username: base.tusername, location: base.tlocation, text: base.tdescription, tretweets: base.tretweets, tlikes: base.tlikes, tcomments: base.tcomments },
    ];

    // Only attempt fallbacks if it's plausibly a missing-key problem; but we'll attempt at least one fallback as well.
    const attempts = missingKeysHint ? fallbackBodies : [fallbackBodies[0], fallbackBodies[1]];

    for (const fb of attempts) {
      // avoid repeating the same body
      const key = preview(fb, 200);
      if (tried.some(t => preview(t, 200) === key)) continue;
      tried.push(fb);
      try {
        console.log('[search] trying fallback body ->', preview(fb, 200));
        const analyzerResult = await tryPostToAnalyzer(fb);

        // success: store & emit
        try {
          try { pushPost?.(analyzerResult); } catch {}
          try { pushItem?.(analyzerResult); } catch {}
          const normalized = externalToUiPost(analyzerResult);
          req.app.emit('post:new', analyzerResult, normalized);
        } catch (e) {
          console.warn('[search] store/emit non-fatal error (fallback)', e?.message ?? e);
        }

        return res.json({ ok: true, data: analyzerResult, usedFallback: fb });
      } catch (innerErr) {
        const st = innerErr?.response?.status;
        const previewBody = preview(innerErr?.response?.data ?? innerErr?.message ?? innerErr);
        console.warn(`[search] fallback attempt failed (HTTP ${st ?? 'ERR'}) preview: ${previewBody}`);
        // continue to next fallback
      }
    }

    // nothing worked — return analyzer's last response (if present) to frontend for debugging
    if (err?.response) {
      return res.status(err.response.status || 500).json({ ok: false, error: err.response.data ?? preview(err) });
    }

    // otherwise generic
    return res.status(500).json({ ok: false, error: 'analyzer_unreachable', detail: preview(err) });
  }
});

export default router;
