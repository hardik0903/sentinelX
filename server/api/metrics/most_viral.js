// server/api/metrics/most_viral.js
// Vercel proxy for the "most_viral" metric endpoint.
const axios = require('axios');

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

  const EXTERNAL = process.env.EXTERNAL_MOST_VIRAL_API
    || 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/most_viral';

  try {
    const r = await axios.get(EXTERNAL, { timeout: 20000 });
    const payload = r.data ?? {};
    return res.status(200).json(payload);
  } catch (err) {
    const status = err?.response?.status ?? null;
    const upstreamBody = err?.response?.data ?? null;
    console.warn('[proxy most_viral] upstream error', previewError(err));

    if (status === 404) {
      return res.status(502).json({
        ok: false,
        error: 'Upstream analyzer endpoint not found (HTTP 404). Check EXTERNAL_MOST_VIRAL_API on server.',
      });
    }

    return res.status(502).json({
      ok: false,
      error: 'upstream_error',
      details: typeof upstreamBody === 'string' ? upstreamBody : previewError(upstreamBody || err),
    });
  }
};
