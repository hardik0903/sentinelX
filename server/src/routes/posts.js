// server/src/routes/posts.js
// Handles in-memory store of incoming posts and webhook receiver
import express from 'express';
import crypto from 'crypto';
import { externalToUiPost } from '../utils/normalize.js';

const router = express.Router();

// in-memory store (most recent first)
let store = [];

/**
 * pushItem(rawApiObj)
 * - pushes to in-memory store (caps at STORE_LIMIT)
 * - returns normalized UI post
 */
export function pushItem(rawApiObj) {
  const STORE_LIMIT = Number(process.env.STORE_LIMIT || 1000);

  // push raw object (keep complete payload for provenance)
  store.unshift(rawApiObj);
  if (store.length > STORE_LIMIT) store = store.slice(0, STORE_LIMIT);

  // normalize for UI and return
  return externalToUiPost(rawApiObj);
}

/**
 * verifyWebhookSignature(req)
 * - verifies HMAC-SHA256 signature in header "x-hub-signature-256"
 * - the header format is expected: "sha256=<hex>"
 * - if WEBHOOK_SECRET not configured, verification is skipped (accepts)
 */
function verifyWebhookSignature(req) {
  const secret = process.env.WEBHOOK_SECRET || '';
  if (!secret) return { ok: true, reason: 'no-secret' };

  const signature = (req.get('x-hub-signature-256') || '').trim();
  if (!signature) return { ok: false, reason: 'missing-signature' };

  // compute HMAC of raw body — express.json() already parsed body; need raw for perfect verification.
  // To keep it simple, we'll compute HMAC over JSON.stringify(req.body)
  const bodyRaw = JSON.stringify(req.body);
  const hmac = crypto.createHmac('sha256', secret).update(bodyRaw).digest('hex');
  const expected = `sha256=${hmac}`;
  if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) {
    return { ok: false, reason: 'invalid-signature' };
  }
  return { ok: true, reason: 'verified' };
}

// GET /api/posts  -> return stored raw posts (most recent first)
router.get('/', (req, res) => {
  res.json(store);
});

// POST /api/posts/webhook  -> external services POST analyzed results here
router.post('/webhook', (req, res) => {
  try {
    // Optional HMAC verification
    const verification = verifyWebhookSignature(req);
    if (!verification.ok) {
      return res.status(401).json({ ok: false, error: 'invalid_signature', reason: verification.reason });
    }

    const payload = req.body;
    if (!payload || (!payload.tid && !payload.flaggedtype)) {
      return res.status(400).json({ ok: false, error: 'invalid_payload', message: 'Expected analyzer payload' });
    }

    // store & normalize
    const normalized = pushItem(payload);

    // emit an event so server.js can broadcast via socket.io
    req.app.emit('post:new', payload, normalized);

    return res.json({ ok: true, normalized });
  } catch (err) {
    console.error('webhook handler error', err);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

export default router;
