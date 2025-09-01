// client/src/components/SearchPanel.tsx
import React, { useState } from 'react';
import axios from 'axios';
import { Search, X, Loader2, Copy, Download } from 'lucide-react';

type Result = any;

function niceLabel(result: Result) {
  const label =
    result?.campaign?.label ??
    result?.flaggedtype?.category ??
    'unknown';
  const lower = String(label).toLowerCase();
  if (lower.includes('anti')) return { text: 'Anti-India', kind: 'anti' as const };
  return { text: 'Not Anti-India', kind: 'not-anti' as const };
}

/** Safely pick the description text from various analyzer output shapes */
function pickDescription(result: Result) {
  return (
    result?.impact?.description ||
    result?.impact?.descripton || // earlier typo in examples
    result?.description ||
    result?.tdescription ||
    result?.text ||
    ''
  );
}

export default function SearchPanel() {
  const [username, setUsername] = useState('');
  const [location, setLocation] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportGeneratedAt, setReportGeneratedAt] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);

  const apiBase = import.meta.env.VITE_API_BASE ?? 'http://localhost:5001/api';
  const REPORT_API = `${apiBase}/report`; // use server proxy

  // Candidate fallback payload shapes (ordered)
  function fallbackPayloads(query: string, username?: string, location?: string) {
    const arr: any[] = [];
    arr.push({ tdescription: query }); // original
    arr.push({ text: query });
    arr.push({ q: query });
    arr.push({ query: query });
    arr.push({ input: query });
    arr.push({ tweet: query });
    arr.push({ tweets: [query] });
    arr.push({ documents: [{ id: '1', text: query }] });

    if (username) {
      arr.unshift({ tdescription: query, tusername: username });
      arr.push({ text: query, tusername: username });
    }
    if (location) {
      arr.unshift({ tdescription: query, tlocation: location });
      arr.push({ text: query, tlocation: location });
    }
    return arr;
  }

  async function tryPostToProxy(body: any) {
    const url = `${apiBase}/search`;
    return axios.post(url, body, { timeout: 20000 });
  }

  function isMissingKeysError(respData: any): boolean {
    if (!respData) return false;
    try {
      const preview = respData?.upstreamPreview ?? respData?.details ?? respData?.error ?? respData;
      if (!preview) return false;
      const asString = typeof preview === 'string' ? preview.toLowerCase() : JSON.stringify(preview).toLowerCase();
      return asString.includes('missing required keys') || asString.includes('missing keys') || asString.includes('missing required');
    } catch (e) {
      return false;
    }
  }

  // Parse JSON body if user pasted a JSON object; otherwise treat as plain text
  function parseUserInput(raw: string) {
    const s = raw?.trim();
    if (!s) return null;
    // If it looks like JSON, try to parse
    if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
      try {
        const parsed = JSON.parse(s);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch {
        // fallthrough, treat as plain text
      }
    }
    return null;
  }

  async function onAnalyze() {
    setError(null);
    setResult(null);
    setCopied(false);
    setReportError(null);
    setReportGeneratedAt(null);
    setStatusText(null);

    if (!text || text.trim().length === 0) {
      setError('Please paste tweet text or JSON to analyze.');
      return;
    }

    setLoading(true);
    setStatusText('Preparing payload…');

    // If user pasted a JSON object, use it (so fields like tid/tusername/tlocation are preserved)
    const parsed = parseUserInput(text);
    let initialPayload: any;
    if (parsed) {
      if (Array.isArray(parsed)) {
        // Some analyzers accept documents array; wrap or forward as-is
        initialPayload = parsed;
      } else {
        initialPayload = { ...parsed };
      }
      // If user left username/location inputs in UI, but JSON didn't include them, merge them
      if (username && !initialPayload.tusername && !initialPayload.username) initialPayload.tusername = username;
      if (location && !initialPayload.tlocation && !initialPayload.location) initialPayload.tlocation = location;
    } else {
      // plain text path
      initialPayload = { tdescription: text };
      if (username) initialPayload.tusername = username;
      if (location) initialPayload.tlocation = location;
    }

    setStatusText(`Sending payload with keys: ${Object.keys(initialPayload).join(', ')}`);

    let lastErr: any = null;

    try {
      // First quick attempt using chosen payload
      try {
        const resp = await tryPostToProxy(initialPayload);
        const data = resp.data;
        if (data?.ok) {
          setResult(data.data);
          setStatusText('Analyzer returned results.');
          setLoading(false);
          return;
        }
        lastErr = { response: { data } };
        if (!isMissingKeysError(data)) {
          // not missing-keys; surface error
          const friendly = typeof data?.error === 'string' ? data.error : JSON.stringify(data?.error || data);
          throw new Error(`Analyzer error: ${friendly}`);
        }
        // else fall through to fallback attempts
      } catch (err: any) {
        lastErr = err;
        const respData = err?.response?.data ?? null;
        if (!isMissingKeysError(respData) && err?.response?.status !== 502 && err?.response?.status !== 400) {
          // Not a missing-keys scenario — present helpful message and stop
          if (err?.response) {
            const st = err.response.status;
            const body = err.response.data;
            if (st === 404) {
              setError('Analyzer endpoint not found (HTTP 404). Check server EXTERNAL_API_URL and path.');
            } else if (st === 400) {
              const msg = body?.error || body?.message || JSON.stringify(body);
              setError(`Analyzer rejected payload (400): ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
            } else {
              setError(`Analyzer HTTP ${st}: ${JSON.stringify(body)}`);
            }
          } else if (err?.code === 'ECONNABORTED') {
            setError('Request timed out. The analyzer may be slow or unreachable.');
          } else {
            setError(err?.message || 'Network error');
          }
          setLoading(false);
          return;
        }
        setStatusText('Analyzer reported missing required keys. Trying fallback shapes...');
      }

      // Fallback attempts (frontend tries some shapes — server also tries shapes)
      const candidates = fallbackPayloads(text, username, location);
      for (let i = 0; i < candidates.length; i++) {
        const body = candidates[i];
        try {
          setStatusText(`Fallback attempt ${i + 1}/${candidates.length} — keys: ${Object.keys(body).join(',')}`);
          const resp = await tryPostToProxy(body);
          const data = resp.data;
          if (data?.ok) {
            setResult(data.data);
            setStatusText(`Analyzer returned results (payload: ${Object.keys(body).join(',')}).`);
            setLoading(false);
            return;
          }
          lastErr = { response: { data } };
          await new Promise((r) => setTimeout(r, 200));
        } catch (err2: any) {
          lastErr = err2;
          await new Promise((r) => setTimeout(r, 200));
          continue;
        }
      }

      // all attempts exhausted
      setError('Analyzer rejected all tried payload shapes. Check analyzer schema and server EXTERNAL_API_URL.');
      const upstreamPreview = lastErr?.response?.data?.upstreamPreview ?? lastErr?.response?.data ?? lastErr?.message ?? null;
      console.warn('Analyzer final failure preview:', upstreamPreview);
      setStatusText(typeof upstreamPreview === 'string' ? upstreamPreview : JSON.stringify(upstreamPreview));
    } catch (outerErr: any) {
      console.error('Search error', outerErr);
      const msg = outerErr?.response?.data?.error ?? outerErr?.message ?? String(outerErr);
      setError(`Search failed: ${msg}`);
      const upstream = outerErr?.response?.data?.upstreamPreview ?? outerErr?.response?.data?.details;
      if (upstream) setStatusText(String(upstream).slice(0, 1000));
    } finally {
      setLoading(false);
    }
  }

  function onReset() {
    setUsername('');
    setLocation('');
    setText('');
    setResult(null);
    setError(null);
    setCopied(false);
    setReportError(null);
    setReportGeneratedAt(null);
    setStatusText(null);
  }

  const labelInfo = result ? niceLabel(result) : null;
  const keywords: string[] = (result?.flaggedtype?.keywordsDiscovered ?? result?.flaggedtype?.keywords ?? []) as string[];
  const descriptionText = result ? pickDescription(result) : '';

  async function onCopyDescription() {
    if (!descriptionText) return;
    try {
      await navigator.clipboard.writeText(descriptionText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function onGenerateReport() {
    setReportError(null);
    if (!result) {
      setReportError('No analysis result to generate a report from.');
      return;
    }

    setGenerating(true);
    try {
      const payload = { ...result };

      const resp = await axios.post(REPORT_API, payload, {
        responseType: 'blob',
        timeout: 60000,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/pdf',
        },
      });

      const contentType = (resp.headers['content-type'] || '').toLowerCase();
      if (contentType.includes('application/json')) {
        const text = await new Response(resp.data).text();
        let obj = null;
        try { obj = JSON.parse(text); } catch {}
        setReportError(obj?.error || obj?.message || 'Report generation failed (json)');
        setGenerating(false);
        return;
      }

      const now = new Date();
      setReportGeneratedAt(now.toLocaleString());

      const tid = result?.tid ?? result?.tusername ?? 'report';
      const timestamp = now.toISOString().replace(/[:.]/g, '-');
      const filename = `narrativex_report_${String(tid)}_${timestamp}.pdf`;

      const blob = new Blob([resp.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Report generation error', err);
      if (err?.response && err.response.data) {
        try {
          const reader = new FileReader();
          reader.onload = () => {
            const text = String(reader.result || '');
            try {
              const json = JSON.parse(text);
              setReportError(json.error || json.message || 'Report generation failed');
            } catch {
              setReportError('Report generation failed (server returned unexpected response).');
            }
          };
          reader.readAsText(err.response.data);
        } catch {
          setReportError('Report generation failed (unexpected server response).');
        }
      } else if (err?.code === 'ECONNABORTED') {
        setReportError('Report generation timed out. Try again later.');
      } else if (err?.message) {
        setReportError(`Network error: ${err.message}`);
      } else {
        setReportError('Failed to generate report (unknown network error).');
      }
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="bg-zinc-900/50 border border-zinc-700 rounded-2xl p-6 shadow-lg">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-gradient-to-br from-red-500 to-orange-400 shadow">
            <Search className="text-white" />
          </div>
          <div>
            <h3 className="text-xl font-semibold text-zinc-100">Quick Narrative Search</h3>
            <p className="text-sm text-zinc-400">Paste tweet content or JSON object to analyze for anti-India narratives</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onReset} title="Reset" className="p-2 rounded-md bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white">
            <X />
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-3">
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="@username (optional)"
          className="lg:col-span-1 bg-zinc-800 border border-zinc-700 rounded-lg p-2 text-sm text-zinc-200"
        />
        <input
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Location (optional)"
          className="lg:col-span-1 bg-zinc-800 border border-zinc-700 rounded-lg p-2 text-sm text-zinc-200"
        />
        <div className="lg:col-span-1 flex items-center gap-2">
          <button
            onClick={onAnalyze}
            disabled={loading}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl shadow ${loading ? 'bg-zinc-700/40 cursor-wait' : 'bg-gradient-to-r from-red-500 to-orange-400'}`}
          >
            {loading ? <Loader2 className="animate-spin" /> : <Search />}
            <span className="font-semibold text-sm">Analyze</span>
          </button>
          <button onClick={onReset} className="px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-md text-sm text-zinc-300">Reset</button>
        </div>
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        placeholder=''
        className="mt-4 w-full bg-zinc-800 border border-zinc-700 rounded-lg p-3 text-sm text-zinc-200 resize-none"
      />

      <div className="mt-4">
        {statusText && <div className="text-xs text-zinc-300 mb-2">{}</div>}
        {error && <div className="bg-red-900/40 border border-red-700 text-red-200 p-3 rounded-md">{error}</div>}

        {result && (
          <div className="mt-3 bg-zinc-800/40 border border-zinc-700 rounded-xl p-4">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-lg font-bold text-orange-300">
                  {labelInfo ? labelInfo.text : (result.flaggedtype?.category ?? 'Unknown')}
                </h4>
                <p className="text-xs text-zinc-400 mt-1">
                  <span className="mr-2">User: <span className="text-zinc-200 font-medium">{result.tusername ?? result.username ?? '—'}</span></span>
                  <span>Location: <span className="text-zinc-200 font-medium">{result.location ?? result.tlocation ?? '—'}</span></span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                {descriptionText && (
                  <button
                    onClick={onCopyDescription}
                    title="Copy description"
                    className="flex items-center gap-2 px-3 py-1.5 bg-zinc-800 border border-zinc-700 rounded-md text-sm text-zinc-300 hover:bg-zinc-700/60"
                  >
                    <Copy className="h-4 w-4" />
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                )}

                <button
                  onClick={onGenerateReport}
                  disabled={generating}
                  title="Generate PDF report"
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium ${generating ? 'bg-zinc-700/40 cursor-wait border border-zinc-700 text-zinc-400' : 'bg-gradient-to-r from-amber-500 to-orange-400 text-zinc-900 shadow'}`}
                >
                  {generating ? <Loader2 className="animate-spin h-4 w-4" /> : <Download className="h-4 w-4" />}
                  <span>{generating ? 'Generating...' : 'Generate Report'}</span>
                </button>
              </div>
            </div>

            <div className="mt-4 bg-zinc-900/30 border border-zinc-700 rounded-lg p-4">
              <h5 className="text-sm font-semibold text-zinc-300">Impact / Description</h5>
              <p className="mt-2 text-sm text-zinc-200 whitespace-pre-line">
                {descriptionText || <span className="text-zinc-500">No description provided by the analyzer.</span>}
              </p>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              {reportError && <div className="text-sm text-red-300 bg-red-900/20 p-2 rounded-md border border-red-800">{reportError}</div>}
              {reportGeneratedAt && <div className="text-xs text-zinc-400">Report generated at: <span className="text-zinc-200 font-medium">{reportGeneratedAt}</span></div>}
            </div>

            <div className="mt-4">
              <h5 className="text-sm text-zinc-300 font-semibold">Keywords Detected</h5>
              <div className="mt-2 flex flex-wrap gap-2">
                {Array.isArray(keywords) && keywords.length ? (
                  keywords.map((kw) => (
                    <span key={kw} className="px-2 py-1 text-xs bg-red-600/20 text-red-300 rounded-full font-medium">{kw}</span>
                  ))
                ) : (
                  <span className="text-xs text-zinc-500">No keywords detected</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
