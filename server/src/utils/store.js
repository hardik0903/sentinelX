// server/src/utils/store.js
// simple in-memory store used by the search route and other routes.
// Replace with DB later as needed.

const STORE_LIMIT = Number(process.env.STORE_LIMIT || 2000);

const _state = {
  posts: [],        // raw analyzer objects, newest first
  keywords: [],
  alerts: [],
};

export function pushPost(raw) {
  if (!raw) return null;
  _state.posts.unshift(raw);
  if (_state.posts.length > STORE_LIMIT) _state.posts = _state.posts.slice(0, STORE_LIMIT);
  return raw;
}

export function listPosts(limit = 200) {
  return _state.posts.slice(0, Math.min(limit, _state.posts.length));
}

export function pushKeyword(k) {
  if (!k) return null;
  _state.keywords.unshift(k);
  return k;
}

export function listKeywords() {
  return _state.keywords;
}

export function pushAlert(a) {
  if (!a) return null;
  _state.alerts.unshift(a);
  return a;
}

export default _state;
