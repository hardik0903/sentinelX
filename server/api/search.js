// server/api/search.js
const axios = require('axios');

function localAnalyzerFallback(payload = {}) {
  const text = String(payload.tdescription || payload.text || '').trim();
  const lower = text.toLowerCase();
  const isAnti = lower.includes('anti') || lower.includes('eradicate') || lower.includes('ghazwa') || (lower.includes('india') && lower.includes('hate'));
  const topics = [];
  if (lower.includes('india')) topics.push('india');
  if (lower.includes('freedom')) topics.push('freedom');
  return {
    tid: payload.tid || `local-${Date.now()}`,
    tusername: payload.tusername || payload.username || 'local_user',
    location: payload.tlocation || payload.location || '',
    flaggedtype: {
      category: isAnti ? 'Anti-India' : 'Not Anti-India',
      reasonflagged: isAnti ? 'Detected hateful/anti-India narrative (local fallback)' : 'No clear anti-India indicator (local fallback)',
      topicscovered: topics,
      flaggedscore: isAnti ? 0.9 : 0.1,
      engageScore: isAnti ? 12.3 : 1.2,
      hatedScore: isAnti ? 0.8 : 0.02,
      negativeScore: isAnti ? 0.7 : 0.03,
      raw: {}
    },
    impact: { description: 'Local fallback (EXTERNAL_API_URL not configured).' },
    keywordsDiscovered: topics,
    text
  };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });

  const EXTERNAL = process.env.EXTERNAL_API_URL || '';

  try {
    if (!EXTERNAL) {
      // return a helpful, consistent payload so frontend works without upstream
      return res.json({ ok: true, data: localAnalyzerFallback(req.body || {}) });
    }

    const upstream = await axios.post(EXTERNAL, req.body || {}, { timeout: 20000, headers: { 'Content-Type': 'application/json' } });
    return res.json({ ok: true, data: upstream.data || {} });
  } catch (err) {
    const status = err?.response?.status || null;
    if (status === 404) {
      return res.status(502).json({ ok: false, error: 'Analyzer endpoint not found (HTTP 404). Check EXTERNAL_API_URL.' });
    }
    const details = err?.response?.data ?? (err?.message || String(err));
    return res.status(502).json({ ok: false, error: 'Analyzer proxy error', details: typeof details === 'string' ? details : JSON.stringify(details).slice(0, 1000) });
  }
};
