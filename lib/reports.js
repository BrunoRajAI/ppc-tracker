// Parses the three Google Ads UI exports the tracker runs on. Header names are what Google Ads writes;
// column order and extra columns don't matter. Keyword Planner downloads are UTF-16 TSV, the rest UTF-8 CSV.

const FIELDS = {
  keywords: {
    campaign: ['campaign'], adGroup: ['ad group'], keyword: ['keyword', 'search keyword'],
    match: ['match type', 'search keyword match type'], status: ['keyword status', 'status'],
    maxCpc: ['max. cpc', 'max cpc', 'default max. cpc'], clicks: ['clicks'], impr: ['impr.', 'impressions'],
    cost: ['cost'], avgCpc: ['avg. cpc'], conv: ['conversions'], is: ['search impr. share'],
    lostRank: ['search lost is (rank)'], qs: ['quality score', 'qual. score'], currency: ['currency code', 'currency'],
  },
  planner: {
    keyword: ['keyword'], volume: ['avg. monthly searches'], competition: ['competition'],
    low: ['top of page bid (low range)'], high: ['top of page bid (high range)'], currency: ['currency'],
  },
  auction: {
    domain: ['display url domain'], campaign: ['campaign'], is: ['impression share', 'search impr. share'],
    overlap: ['overlap rate'], above: ['position above rate'], top: ['top of page rate'],
    absTop: ['abs. top of page rate'], outrank: ['outranking share'],
  },
};
const TEXT = new Set(['campaign', 'adGroup', 'keyword', 'match', 'status', 'currency', 'competition', 'domain']);
export const TYPES = { keywords: 'Keywords report', planner: 'Keyword Planner', auction: 'Auction insights' };

function decode(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  return new TextDecoder('utf-8').decode(b).replace(/^﻿/, '');
}

// RFC 4180-ish: quoted fields, doubled quotes, newlines inside quotes.
function rows(text, sep) {
  const out = [[]];
  let cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { out.at(-1).push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      out.at(-1).push(cell); cell = ''; out.push([]);
    } else cell += c;
  }
  out.at(-1).push(cell);
  return out.filter((r) => r.some((c) => c.trim()));
}

// "$1,234.50" → 1234.5, "45.3%" → 0.453, "< 10%" → 0.1, "--" → null
export function toNum(v) {
  const s = String(v ?? '').trim();
  if (!s || s === '--' || s === ' --') return null;
  const n = Number(s.replace(/[^0-9.\-]/g, ''));
  if (!Number.isFinite(n) || !/[0-9]/.test(s)) return null;
  return s.includes('%') ? +(n / 100).toFixed(6) : n;
}

export function parseReport(buf) {
  const text = decode(buf);
  const firstLines = text.slice(0, 4000);
  const sep = firstLines.split('\t').length > firstLines.split(',').length ? '\t' : ',';
  const all = rows(text, sep);
  const norm = (h) => h.trim().toLowerCase();
  const find = (header, aliases) => header.findIndex((h) => aliases.some((a) => norm(h) === a || norm(h).startsWith(`${a} (`)));

  // Exports start with 1–2 title lines; the header is the first row naming a known column.
  for (let i = 0; i < Math.min(all.length, 10); i++) {
    const header = all[i];
    const type = find(header, ['display url domain']) >= 0 ? 'auction'
      : find(header, ['avg. monthly searches']) >= 0 ? 'planner'
      : find(header, FIELDS.keywords.keyword) >= 0 && find(header, ['clicks', 'cost']) >= 0 ? 'keywords' : null;
    if (!type) continue;
    const cols = Object.fromEntries(Object.entries(FIELDS[type]).map(([f, a]) => [f, find(header, a)]).filter(([, j]) => j >= 0));
    const key = type === 'auction' ? 'domain' : 'keyword';
    const data = all.slice(i + 1)
      .map((r) => Object.fromEntries(Object.entries(cols).map(([f, j]) => [f, TEXT.has(f) ? (r[j] ?? '').trim() : toNum(r[j])])))
      .filter((r) => r[key] && !/^total/i.test(r[key]) && !/^total/i.test(r.campaign || ''));
    return { type, rows: data };
  }
  throw new Error('Not a recognised export. Upload a Google Ads Keywords report, a Keyword Planner download, or Auction insights.');
}
