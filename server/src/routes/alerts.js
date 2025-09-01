// server/src/routes/alerts.js
import express from 'express';
const router = express.Router();

let alerts = [
  { id: 'a1', type: 'demo', score: 0.8, reason: 'demo alert', status: 'open', created_at: new Date().toISOString() }
];

router.get('/', (req, res) => res.json(alerts));
router.post('/ack', (req, res) => {
  const { id } = req.body || {};
  alerts = alerts.map(a => a.id === id ? { ...a, status: 'ack' } : a);
  res.json({ ok: true });
});
router.post('/new', (req, res) => {
  const { type, score, reason } = req.body || {};
  const id = 'a' + (alerts.length + 1);
  const a = { id, type: type || 'Alert', score: score ?? 0, reason: reason || 'N/A', status: 'open', created_at: new Date().toISOString() };
  alerts.unshift(a);
  res.json(a);
});

export default router;
