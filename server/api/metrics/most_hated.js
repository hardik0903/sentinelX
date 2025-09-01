// server/api/metrics/most_hated.js
// Simple Vercel-friendly proxy for the "most_hated" metric.
// Returns upstream response or a helpful error object (JSON).
const axios = require('axios');

/** Small helper to safely preview an error for logs/response */
function previewError(err) {
  try {
    if (!err) return String(err);
    if (err instanceof Error) return err.message;
    return typeof err === 'string' ? err : JSON.stringify(err).slice(0, 1000);
  } catch (e) {
    return String(err);
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'method_not_allowed', allowed: ['GET'] });
  }

  const EXTERNAL = process.env.EXTERNAL_MOST_HATED_API
    || 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/most_hated';

  try {
    const r = await axios.get(EXTERNAL, { timeout: 20000 });
    const payload = r.data ?? [];

    // Prefer returning upstream shape directly if it's already an array/object
    return res.status(200).json(payload);
  } catch (err) {
    const status = err?.response?.status ?? null;
    const upstreamBody = err?.response?.data ?? null;
    console.warn('[proxy most_hated] upstream error', previewError(err));

    if (status === 404) {
      return res.status(502).json({
        ok: false,
        error: 'Upstream analyzer endpoint not found (HTTP 404). Check EXTERNAL_MOST_HATED_API on server.',
      });
    }

    return res.status(502).json({
      ok: false,
      error: 'upstream_error',
      details: typeof upstreamBody === 'string' ? upstreamBody : previewError(upstreamBody || err),
    });
  }
};
