// server/src/mockData.js
// Lightweight mock generator — no external libs required.
// Produces posts matching the API shape:
// {
//   flaggedtype: {
//     "Engage score": "3.36",
//     "Hated score": "0.60",
//     "Negative score": "0.08",
//     "category": "anti-india",
//     "keywordsDiscovered": [ "fascist", "destroyed", "#Endia" ]
//   },
//   impact: { description: "..." },
//   location: "City, Country",
//   tid: "12345",
//   tusername: "@testuser"
// }

const SAMPLE_USERNAMES = [
  'testuser', 'user_alpha', 'pak_pfc', 'observer23', 'redditor_ak', 'anon123', 'campaign_bot', 'news_wire'
];

const SAMPLE_COUNTRIES = [
  'India','Pakistan','USA','UK','Canada','UAE','Australia','Germany','Netherlands'
];

const SAMPLE_CITIES = [
  'New Delhi','Lahore','Islamabad','Mumbai','Karachi','London','New York','Toronto','Dubai'
];

const SAMPLE_KEYWORDS = [
  'fascist','oppression','violations','#Endia','boycott','propaganda','disinformation','sovereignty','violence'
];

const CATEGORIES = ['anti-india', 'neutral', 'provocative'];

/** small helpers **/
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function pick(arr) { return arr[randInt(0, arr.length - 1)]; }
function pickUnique(arr, n) {
  const copy = arr.slice(); const out = [];
  for (let i = 0; i < n && copy.length; i++) {
    const idx = Math.floor(Math.random() * copy.length);
    out.push(copy.splice(idx, 1)[0]);
  }
  return out;
}

/** produce one API-shaped post **/
export function makeApiPost(overrides = {}) {
  const username = pick(SAMPLE_USERNAMES) + String(randInt(1,999));
  const city = pick(SAMPLE_CITIES);
  const country = pick(SAMPLE_COUNTRIES);
  // Generate scores -> strings (to match your API)
  const engageScore = (Math.random() * 50 + 0.5).toFixed(2);       // e.g. "3.36" or "12.45"
  const hatedScore = (Math.random() * 0.99).toFixed(2);           // 0.00 - 0.99
  const negativeScore = (Math.random() * 0.5).toFixed(2);         // 0.00 - 0.5
  const keywords = pickUnique(SAMPLE_KEYWORDS, randInt(1, 3));

  const apiObj = {
    flaggedtype: {
      "Engage score": String(engageScore),
      "Hated score": String(hatedScore),
      "Negative score": String(negativeScore),
      "category": pick(CATEGORIES),
      "keywordsDiscovered": keywords
    },
    impact: {
      description: `Auto-generated example: narrative contains ${keywords.join(', ')}.`
    },
    location: `${city}, ${country}`,
    tid: String(Date.now() + randInt(1, 9999)), // unique-ish id
    tusername: '@' + username
  };

  return { ...apiObj, ...overrides };
}

/** produce many posts **/
export function seedPosts(count = 20) {
  return Array.from({ length: count }, () => makeApiPost());
}
