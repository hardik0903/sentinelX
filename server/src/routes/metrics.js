// server/src/routes/metrics.js
import express from 'express';
import axios from 'axios';
const router = express.Router();

const EXTERNAL_GEO = process.env.EXTERNAL_GEO_API || process.env.VITE_GEO_API || '';

router.get('/location', async (req, res) => {
  if (!EXTERNAL_GEO) {
    return res.status(404).json({ ok: false, error: 'no external geo configured' });
  }
  try {
    const resp = await axios.get(EXTERNAL_GEO, { timeout: 15000 });
    return res.json(resp.data);
  } catch (err) {
    console.error('[metrics proxy] fetch error', err?.message ?? err);
    const status = err?.response?.status || 502;
    return res.status(status).json({ ok: false, error: 'downstream_error', detail: String(err?.message ?? err) });
  }
});

export default router;
