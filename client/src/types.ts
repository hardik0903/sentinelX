// client/src/types.ts
export type ApiFlaggedType = {
  'Engage score'?: string;
  'Hated score'?: string;
  'Negative score'?: string;
  category?: string;
  keywordsDiscovered?: string[];
  keywords?: string[];
  engageScore?: number;
  hatedScore?: number;
  negativeScore?: number;
  flaggedscore?: number;
  reasonflagged?: string;
  topicscovered?: string[];
  [k: string]: any;
};

export type ApiPost = {
  campaign?: { global?: string; label?: string; local?: string } | Record<string, any>;
  flaggedtype?: ApiFlaggedType;
  impact?: { description?: string; [k: string]: any };
  location?: string;
  tid?: string;
  tusername?: string;
  engagement?: {
    tlikes?: number;
    tretweets?: number;
    tcomments?: number;
    tengagement?: number;
    total?: number;
    likes?: number;
    retweets?: number;
    comments?: number;
    [k: string]: any;
  } | null;
  [k: string]: any;
};

/* ---------- Normalized client types used by the UI ---------- */

export type FlaggedType = {
  category: string;
  reasonflagged: string;
  topicscovered: string[];   // canonical topic list
  flaggedscore: number;      // canonical numeric score (0..1) used for coloring/severity
  engageScore: number;       // numeric (0..)
  hatedScore: number;
  negativeScore: number;
  raw?: ApiFlaggedType;
};

export type Impact = {
  description: string;
};

export type Engagement = {
  total: number;
  retweets: number;
  likes: number;
  comments: number;
};

export type Post = {
  tid: string;
  tusername: string;
  location?: string;
  received_at?: number;
  flaggedtype: FlaggedType;
  impact: Impact;
  engagement: Engagement;
  campaign?: { global?: string; label?: string; local?: string } | Record<string, any>;
  raw?: ApiPost;
};

/* ---------- Campaigns types ---------- */

/**
 * Raw campaigns endpoint returns nested object: topic -> campaignKey -> { label, tdescription: [] }
 */
export type RawCampaignsResponse = Record<
  string,
  Record<
    string,
    {
      label?: string;
      tdescription?: string[] | any;
      [k: string]: any;
    }
  >
>;

/**
 * Flattened campaign item used by UI
 */
export type CampaignItem = {
  id: string;     // e.g. "kashmir_conflict__chennai_kashmir_protest"
  topic: string;  // top-level key
  name: string;   // inner key
  label: string;  // label string like "anti-india" or "not-anti"
  examples: string[]; // array of example tweet texts
  raw?: any;
};
