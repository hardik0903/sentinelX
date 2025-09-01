// server/src/routes/report.js
import express from 'express';
import axios from 'axios';
import dotenv from 'dotenv';
import PDFDocument from 'pdfkit'; // optional; will catch errors if not present or fails

dotenv.config();
const router = express.Router();
const EXTERNAL_REPORT_URL = process.env.EXTERNAL_REPORT_URL || '';

/** small helper to safely produce a UTF-8 snippet from Buffer/ArrayBuffer */
function snippetFromBuffer(buf, max = 1000) {
  try {
    if (!buf) return '';
    const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    const s = b.toString('utf8');
    return s.slice(0, max);
  } catch (e) {
    return '[unreadable]';
  }
}

/** Create a simple PDF buffer using pdfkit */
async function createPdfBufferFromPayload(payload = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      doc.fontSize(18).text('SentinelX — Threat Report', { underline: true });
      doc.moveDown(0.3);
      const tid = payload.tid || payload.tusername || 'unknown';
      doc.fontSize(10).fillColor('#666').text(`Generated: ${new Date().toLocaleString()}`);
      doc.text(`Source: ${tid}`);
      doc.moveDown(0.3);

      const flagged = payload.flaggedtype || {};
      const category = flagged.category || flagged.label || 'N/A';
      doc.fontSize(12).fillColor('#000').text(`Category: ${category}`);
      doc.moveDown(0.2);

      const description =
        (payload.impact && (payload.impact.description || payload.impact.descripton)) ||
        payload.description ||
        payload.tdescription ||
        payload.text ||
        'No description provided';
      doc.fontSize(11).text('Description / Impact:', { underline: true });
      doc.moveDown(0.1);
      doc.fontSize(10).text(description, { lineGap: 3 });
      doc.moveDown(0.3);

      const keywords = flagged.keywordsDiscovered || flagged.keywords || flagged.topicscovered || [];
      if (Array.isArray(keywords) && keywords.length) {
        doc.fontSize(11).text('Keywords detected:');
        doc.fontSize(10).text(keywords.join(', '));
        doc.moveDown(0.3);
      }

      doc.fontSize(10).fillColor('#666').text('Raw payload (truncated):');
      const rawString = JSON.stringify(payload, null, 2).slice(0, 4000);
      doc.fontSize(9).fillColor('#333').text(rawString, { lineGap: 2 });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/** Create a plain text fallback report (always works) */
function createTextReport(payload = {}, diagnostics = {}) {
  const lines = [];
  lines.push('SentinelX — Threat Report (fallback - text)');
  lines.push(`Generated: ${new Date().toLocaleString()}`);
  lines.push('');
  const tid = payload.tid || payload.tusername || 'unknown';
  lines.push(`Source: ${tid}`);
  lines.push('');

  const flagged = payload.flaggedtype || {};
  const category = flagged.category || flagged.label || 'N/A';
  lines.push(`Category: ${category}`);
  lines.push('');
  const description =
    (payload.impact && (payload.impact.description || payload.impact.descripton)) ||
    payload.description ||
    payload.tdescription ||
    payload.text ||
    'No description provided';
  lines.push('Description / Impact:');
  lines.push(description);
  lines.push('');
  const keywords = flagged.keywordsDiscovered || flagged.keywords || flagged.topicscovered || [];
  if (Array.isArray(keywords) && keywords.length) {
    lines.push('Keywords detected:');
    lines.push(keywords.join(', '));
    lines.push('');
  }
  lines.push('Raw payload (truncated):');
  lines.push(JSON.stringify(payload, null, 2).slice(0, 4000));
  lines.push('');
  lines.push('--- Diagnostics ---');
  Object.entries(diagnostics).forEach(([k, v]) => {
    lines.push(`${k}: ${String(v).slice(0, 2000)}`);
  });
  return lines.join('\n');
}

/** Main route */
router.post('/', async (req, res) => {
  // If no external URL configured -> try local PDF, else fallback to text
  if (!EXTERNAL_REPORT_URL) {
    try {
      const pdfBuf = await createPdfBufferFromPayload(req.body || {});
      const tid = (req.body && (req.body.tid || req.body.tusername)) ? (req.body.tid || req.body.tusername) : 'report';
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="sentinelx_report_${tid}_${ts}.pdf"`);
      res.setHeader('X-Report-Fallback', 'true');
      return res.send(pdfBuf);
    } catch (err) {
      // pdf creation failed -> return a text fallback and log error
      console.error('[report] pdfkit fallback generation failed:', err && err.stack ? err.stack : err);
      const diagnostics = { pdfError: (err && err.message) ? err.message : String(err) };
      const txt = createTextReport(req.body || {}, diagnostics);
      const tid = (req.body && (req.body.tid || req.body.tusername)) ? (req.body.tid || req.body.tusername) : 'report';
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="sentinelx_report_${tid}_${ts}.txt"`);
      res.setHeader('X-Report-Fallback', 'true');
      res.setHeader('X-Fallback-Type', 'text');
      return res.send(Buffer.from(txt, 'utf8'));
    }
  }

  // Otherwise call external service
  try {
    const resp = await axios.post(EXTERNAL_REPORT_URL, req.body, {
      responseType: 'arraybuffer',
      timeout: 60_000,
      headers: { 'Content-Type': 'application/json', Accept: 'application/pdf' }
    });

    const status = resp.status;
    const contentType = (resp.headers['content-type'] || '').toLowerCase();

    if (status >= 200 && status < 300 && contentType.includes('application/pdf')) {
      // Proxy the PDF
      if (resp.headers['content-disposition']) {
        res.setHeader('Content-Disposition', resp.headers['content-disposition']);
      } else {
        const tid = (req.body && (req.body.tid || req.body.tusername)) ? (req.body.tid || req.body.tusername) : 'report';
        const ts = new Date().toISOString().replace(/[:.]/g, '-');
        res.setHeader('Content-Disposition', `attachment; filename="sentinelx_report_${tid}_${ts}.pdf"`);
      }
      res.setHeader('Content-Type', 'application/pdf');
      return res.send(Buffer.from(resp.data));
    }

    // Non-PDF or non-2xx -> fallback to local PDF or text with diagnostics
    console.warn('[report] external returned non-PDF / non-2xx', { url: EXTERNAL_REPORT_URL, status, contentType });
    const downstreamSnippet = snippetFromBuffer(resp.data, 2000);
    console.warn('[report] downstream snippet:', downstreamSnippet.slice(0, 1000));

    // attempt to create a local PDF
    try {
      const pdfBuf = await createPdfBufferFromPayload(req.body || {});
      const tid = (req.body && (req.body.tid || req.body.tusername)) ? (req.body.tid || req.body.tusername) : 'report';
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="sentinelx_report_${tid}_${ts}.pdf"`);
      res.setHeader('X-Report-Fallback', 'true');
      res.setHeader('X-Downstream-Status', String(status));
      res.setHeader('X-Downstream-Content-Type', String(contentType));
      res.setHeader('X-Downstream-Body-Snippet', downstreamSnippet.slice(0, 1000));
      return res.send(pdfBuf);
    } catch (errPdf) {
      console.error('[report] fallback PDF creation failed after bad downstream response:', errPdf && errPdf.stack ? errPdf.stack : errPdf);
      // return text fallback with diagnostics
      const diagnostics = { downstreamStatus: status, downstreamContentType: contentType, downstreamSnippet };
      diagnostics.pdfError = (errPdf && errPdf.message) ? errPdf.message : String(errPdf);
      const txt = createTextReport(req.body || {}, diagnostics);
      const tid = (req.body && (req.body.tid || req.body.tusername)) ? (req.body.tid || req.body.tusername) : 'report';
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="sentinelx_report_${tid}_${ts}.txt"`);
      res.setHeader('X-Report-Fallback', 'true');
      res.setHeader('X-Fallback-Type', 'text');
      res.setHeader('X-Downstream-Status', String(status));
      res.setHeader('X-Downstream-Content-Type', String(contentType));
      res.setHeader('X-Downstream-Body-Snippet', downstreamSnippet.slice(0, 1000));
      return res.send(Buffer.from(txt, 'utf8'));
    }
  } catch (err) {
    // network / axios error
    console.error('[report] external call failed', err && err.stack ? err.stack : err);
    const downstreamData = err?.response?.data;
    const downstreamStatus = err?.response?.status || null;
    const downstreamContentType = err?.response?.headers ? err.response.headers['content-type'] : null;
    const downstreamSnippet = snippetFromBuffer(downstreamData, 2000);

    // try local PDF
    try {
      const pdfBuf = await createPdfBufferFromPayload(req.body || {});
      const tid = (req.body && (req.body.tid || req.body.tusername)) ? (req.body.tid || req.body.tusername) : 'report';
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="sentinelx_report_${tid}_${ts}.pdf"`);
      res.setHeader('X-Report-Fallback', 'true');
      if (downstreamStatus) res.setHeader('X-Downstream-Status', String(downstreamStatus));
      if (downstreamContentType) res.setHeader('X-Downstream-Content-Type', String(downstreamContentType));
      if (downstreamSnippet) res.setHeader('X-Downstream-Body-Snippet', downstreamSnippet.slice(0, 1000));
      return res.send(pdfBuf);
    } catch (errPdf2) {
      console.error('[report] fallback PDF generation failed after external call error:', errPdf2 && errPdf2.stack ? errPdf2.stack : errPdf2);
      const diagnostics = {
        externalError: (err && err.message) ? err.message : String(err),
        downstreamStatus,
        downstreamContentType,
        downstreamSnippet,
        pdfError: (errPdf2 && errPdf2.message) ? errPdf2.message : String(errPdf2)
      };
      const txt = createTextReport(req.body || {}, diagnostics);
      const tid = (req.body && (req.body.tid || req.body.tusername)) ? (req.body.tid || req.body.tusername) : 'report';
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="sentinelx_report_${tid}_${ts}.txt"`);
      res.setHeader('X-Report-Fallback', 'true');
      res.setHeader('X-Fallback-Type', 'text');
      if (downstreamStatus) res.setHeader('X-Downstream-Status', String(downstreamStatus));
      if (downstreamContentType) res.setHeader('X-Downstream-Content-Type', String(downstreamContentType));
      if (downstreamSnippet) res.setHeader('X-Downstream-Body-Snippet', downstreamSnippet.slice(0, 1000));
      return res.send(Buffer.from(txt, 'utf8'));
    }
  }
});

export default router;

