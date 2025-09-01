// server/api/metrics/trending.js
const axios = require('axios');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'method_not_allowed' });

  const TRENDING = process.env.EXTERNAL_TRENDING_API || 'https://anti-india-tweet-analyzer-16808429129.us-central1.run.app/metrics/trending';

  try {
    const r = await axios.get(TRENDING, { timeout: 20000 });
    return res.json(r.data || {});
  } catch (err) {
    const details = err?.response?.data ?? (err?.message || String(err));
    return res.status(502).json({ ok: false, error: 'upstream_error', details: typeof details === 'string' ? details : JSON.stringify(details).slice(0, 1000) });
  }
};
