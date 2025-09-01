// server/src/routes/keywords.js
import express from 'express';
const router = express.Router();

let keywords = [{ term: '#Example' }];

router.get('/', (req, res) => res.json(keywords));
router.post('/', (req, res) => {
  const { term } = req.body || {};
  if (!term) return res.status(400).json({ error: 'term required' });
  const entry = { term: String(term) };
  keywords.unshift(entry);
  res.json(entry);
});
router.delete('/:term', (req, res) => {
  const t = decodeURIComponent(req.params.term);
  keywords = keywords.filter(k => k.term !== t);
  res.json({ ok: true });
});

export default router;
