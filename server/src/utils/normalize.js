// server/src/utils/normalize.js

export function safeNumber(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  // Accept numbers like "1.00", "1000", "1,200", "50%", "0.75" etc.
  try {
    const s = String(val).trim();
    // If it's a percent like "50%", convert to decimal 0.5
    if (s.endsWith('%')) {
      const num = Number(s.replace(/[^0-9.\-]/g, ''));
      return Number.isFinite(num) ? num / 100 : fallback;
    }
    // Remove commas and non-numeric (except minus and dot)
    const cleaned = s.replace(/,/g, '').replace(/[^\d.\-]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  } catch (e) {
    return fallback;
  }
}

/**
 * Convert external API object -> frontend Post structure
 */
export function externalToUiPost(api = {}) {
  const flagged = api.flaggedtype || api.prediction || {};
  const impact = api.impact || {};
  const campaign = api.campaign || {};

  // parse the core scores (some analyzers return strings like "1.00" or "100")
  const engageScore = safeNumber(flagged['Engage score'] ?? flagged.engage_score ?? flagged.engage ?? 0, 0);
  const hatedScore = safeNumber(flagged['Hated score'] ?? flagged.hated_score ?? flagged.hated ?? 0, 0);
  const negativeScore = safeNumber(flagged['Negative score'] ?? flagged.negative_score ?? flagged.negative ?? 0, 0);

  // topics/keywords may come under different keys
  const topics = Array.isArray(flagged.keywordsDiscovered)
    ? flagged.keywordsDiscovered
    : Array.isArray(flagged.keywords)
      ? flagged.keywords
      : (Array.isArray(api.keywords) ? api.keywords : []);

  // Choose a robust flaggedscore:
  // prefer hatedScore, then negativeScore, then engageScore as last resort.
  // If any number is >1 it's probably already on a >1 scale; we map sensibly:
  let flaggedscore = 0;
  if (Number.isFinite(hatedScore) && hatedScore > 0) flaggedscore = hatedScore;
  else if (Number.isFinite(negativeScore) && negativeScore > 0) flaggedscore = negativeScore;
  else if (Number.isFinite(engageScore) && engageScore > 0) flaggedscore = engageScore;

  // If flaggedscore appears to be an absolute count (e.g. >1 and likely >1 scale),
  // try to bring it into [0,1] preserving relative meaning: if it's >1 and <=100, assume percent-like and /100.
  if (flaggedscore > 1 && flaggedscore <= 100) {
    flaggedscore = flaggedscore / 100;
  }
  // if it's still >1 (weird analyzer scale), clamp to 1
  flaggedscore = Math.max(0, Math.min(1, flaggedscore));

  // engagement numbers fallback across several possible fields
  const likes = safeNumber(api.tlikes ?? api.engagement?.tlikes ?? api.likes ?? api.favorite_count ?? 0, 0);
  const retweets = safeNumber(api.tretweets ?? api.engagement?.tretweets ?? api.retweets ?? api.retweet_count ?? 0, 0);
  const comments = safeNumber(api.tcomments ?? api.engagement?.tcomments ?? api.comments ?? api.reply_count ?? 0, 0);

  // total engagement: prefer explicit total if provided, otherwise sum the parts.
  let total = safeNumber(api.tengagement ?? api.engagement?.total ?? api.total_engagement ?? 0, 0);
  if (!total || total <= 0) total = likes + retweets + comments;

  return {
    tid: String(api.tid ?? api.id ?? api.tweet_id ?? `uid_${Date.now()}`),
    tusername: String(api.tusername ?? api.username ?? api.user ?? 'unknown'),
    flaggedtype: {
      category: String(flagged.category ?? api.category ?? 'unknown'),
      reasonflagged: String(impact.description ?? api.tdescription ?? api.text ?? ''),
      topicscovered: topics,
      flaggedscore,
      engageScore,
      hatedScore,
      negativeScore
    },
    impact: { descripton: String(impact.description ?? api.explanation ?? '') },
    campaign: {
      global: campaign.global ?? null,
      label: campaign.label ?? flagged.category ?? null,
      local: campaign.local ?? null
    },
    location: String(api.location ?? api.tlocation ?? api.place ?? 'Unknown'),
    received_at: Number(api.received_at ?? api.ts ?? api.timestamp ?? Date.now()),
    engagement: {
      total,
      retweets,
      likes,
      comments
    },
    // keep original payload for debugging / provenance
    raw: api
  };
}
