// server/src/autoIngest.js
import axios from 'axios';

const DEFAULT_QUERY = process.env.INGEST_QUERY || 'kashmir OR "Ghazwa-e-Hind" OR #freekashmir';
const DEFAULT_INTERVAL = Number(process.env.INGEST_INTERVAL_MS || 15000); // 15s default
const ANALYZER_URL = process.env.EXTERNAL_API_URL; // expected full analyze endpoint e.g. https://.../analyze
const TW_BEARER = process.env.TWITTER_BEARER_TOKEN || '';
const SOURCE = (process.env.INGEST_SOURCE || 'twitter').toLowerCase();

let intervalHandle = null;
const seen = new Set();

/**
 * Build analyzer input from a tweet object
 * The analyzer samples you've shown expect fields like:
 * { tid, tusername, tlocation, tretweets, tlikes, tcomments, tdescription }
 */
function tweetToAnalyzerPayload(tweet, user) {
  return {
    tid: String(tweet.id),
    tusername: user?.username ? `@${user.username}` : (tweet.author_id ? `@${tweet.author_id}` : '@unknown'),
    tlocation: user?.location || '',
    tretweets: String(tweet.public_metrics?.retweet_count ?? 0),
    tlikes: String(tweet.public_metrics?.like_count ?? 0),
    tcomments: String(tweet.public_metrics?.reply_count ?? 0),
    tdescription: tweet.text || '',
  };
}

async function fetchRecentTweets(query, max_results = 20) {
  // uses Twitter API v2 recent search
  const url = new URL('https://api.twitter.com/2/tweets/search/recent');
  url.searchParams.set('query', query);
  url.searchParams.set('tweet.fields', 'created_at,public_metrics,lang,author_id');
  url.searchParams.set('expansions', 'author_id');
  url.searchParams.set('user.fields', 'username,location');
  url.searchParams.set('max_results', String(Math.min(max_results, 100)));

  const r = await axios.get(url.toString(), {
    headers: { Authorization: `Bearer ${TW_BEARER}` },
    timeout: 15000,
  });
  return r.data;
}

async function analyzeAndPush(rawItem, pushItemFn) {
  if (!ANALYZER_URL) {
    console.warn('[autoIngest] EXTERNAL_API_URL not configured; cannot call analyzer');
    return;
  }
  try {
    // send raw item (tweet-based payload) to analyzer
    const { data } = await axios.post(ANALYZER_URL, rawItem, { timeout: 20000 });
    // analyzer returns analysis object — push into store using pushItemFn from routes/posts.js
    if (data) {
      pushItemFn(data);
      // emit via app event is done elsewhere when pushItem is used inside router (but pushItem returns normalized too)
      console.log('[autoIngest] analyzer returned data for', rawItem.tid ?? '(no tid)');
    }
  } catch (e) {
    console.warn('[autoIngest] analyzer call failed', e?.toString?.().slice(0, 300) ?? e);
  }
}

async function pollTwitter(pushItemFn, query = DEFAULT_QUERY) {
  if (!TW_BEARER) {
    console.warn('[autoIngest] TWITTER_BEARER_TOKEN not set in .env; twitter polling disabled.');
    return;
  }
  try {
    const payload = await fetchRecentTweets(query, 30);
    if (!payload) return;

    const tweets = payload.data || [];
    const users = (payload.includes && payload.includes.users) || [];

    const usersById = users.reduce((acc, u) => { acc[u.id] = u; return acc; }, {});
    for (const t of tweets) {
      if (!t || !t.id) continue;
      if (seen.has(t.id)) continue;

      const user = usersById[t.author_id] || null;
      const analyzerPayload = tweetToAnalyzerPayload(t, user);

      // mark seen before calling analyzer (avoid duplicates on slow calls)
      seen.add(t.id);
      if (seen.size > 10000) { // keep memory bounded
        // cheap reset: remove oldest half
        const arr = Array.from(seen);
        seen.clear();
        arr.slice(Math.floor(arr.length / 2)).forEach(x => seen.add(x));
      }

      // call analyzer and push
      await analyzeAndPush(analyzerPayload, pushItemFn);
    }
  } catch (err) {
    console.warn('[autoIngest] twitter poll failed:', err?.toString?.().slice(0, 300) ?? err);
  }
}

export function startAutoIngest(pushItemFn) {
  // pushItemFn should be the same pushItem exported from routes/posts.js
  if (intervalHandle) return; // already running

  if (SOURCE === 'twitter') {
    console.log('[autoIngest] starting twitter ingest; query=', DEFAULT_QUERY);
    // run once immediately
    pollTwitter(pushItemFn, DEFAULT_QUERY);
    intervalHandle = setInterval(() => pollTwitter(pushItemFn, DEFAULT_QUERY), DEFAULT_INTERVAL);
  } else {
    console.warn('[autoIngest] unknown INGEST_SOURCE. supported: twitter. Nothing started.');
  }
}

export function stopAutoIngest() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
