// Keyword ideas for a landing page, as a small fixed pipeline:
// read page → agent suggests buyer keywords + data source suggests keywords for the URL → look up volume
// → agent keeps only commercial/transactional keywords relevant to the page. Numbers come only from the data sources.
import { ask, jsonArray } from './ai.js';
import { dfsConfigured, dfsSiteIdeas, dfsVolume } from './dataforseo.js';
import { listAccounts, liveConfigured, plannerIdeas, plannerMetrics } from './google-ads.js';
import { readPage } from './page.js';
import { kwKey } from './rules.js';

const pageBrief = (p) => `URL: ${p.url}\nTitle: ${p.title}\nMeta description: ${p.description}\nHeadings: ${p.headings.join(' | ')}\nPage text: ${p.text}`;

const SEED = `You are a senior Google Ads strategist. From the landing page below, list 30 search keywords that people ready to buy, hire, book, get a quote or compare providers would type, for exactly what this page offers.
Commercial intent (comparing: best, top, vs, reviews, pricing, cost) or transactional intent (buy, price, quote, near me, rental, supplier, order, hire). No informational queries (what is, how to, definition).
Write them as real searchers type them: lowercase, 2-6 words, no brand names of competitors, no punctuation.
Answer with only a JSON array of strings.`;

const CLASSIFY = `You are a senior Google Ads strategist. You get a landing page and candidate keywords. Keep a keyword only if
1) its search intent is commercial (researching which product/provider to choose) or transactional (ready to buy, book, get a quote, rent, order), and
2) a searcher would be satisfied landing on THIS page (same product/service, location if the page is local).
Answer with only a JSON array, one item per kept keyword: ["keyword exactly as given", "commercial" or "transactional", relevance 3-5, "why, max 10 words"].
Drop everything else. Do not add keywords that are not in the list.`;

// Valid ad keyword: Planner and DataForSEO reject long or symbol-heavy strings.
const usable = (k) => /^[\p{L}\p{N}][\p{L}\p{N} '&-]{1,79}$/u.test(k) && k.split(' ').length <= 10;

// Picks the first agent answer row shape we can trust; anything malformed is dropped.
export function mergeIdeas(kept, metrics) {
  const seen = new Set();
  return kept.flatMap((r) => {
    if (!Array.isArray(r) || typeof r[0] !== 'string') return [];
    const key = kwKey(r[0]); const intent = String(r[1]).toLowerCase();
    if (seen.has(key) || !['commercial', 'transactional'].includes(intent)) return [];
    seen.add(key);
    return [{ keyword: r[0], intent, relevance: Math.min(5, Math.max(1, Number(r[2]) || 3)), why: String(r[3] || ''), ...(metrics.get(key) || { source: 'Agent only' }) }];
  }).sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1) || b.relevance - a.relevance);
}

export async function findIdeas(rawUrl) {
  const page = await readPage(rawUrl);
  const notes = [];
  const metrics = new Map();
  const add = (rows, source, currency) => rows.forEach((r) => { const k = kwKey(r.keyword); if (!metrics.get(k)?.volume) metrics.set(k, { ...r, source, currency }); });

  // Keyword Planner first (free); DataForSEO only when Planner can't answer (paid).
  let account = null, planner = false;
  if (liveConfigured()) account = (await listAccounts().catch((e) => { notes.push(`Google Ads: ${e.message}`); return []; }))[0];
  const [seedText, plannerList] = await Promise.all([
    ask(SEED, pageBrief(page), 900),
    account ? plannerIdeas(account.id, page.url).catch((e) => {
      notes.push(/explorer access|basic or standard/i.test(e.message) ? 'Keyword Planner is waiting for Google to approve Basic API access.' : `Keyword Planner: ${e.message}`);
      return null;
    }) : null,
  ]);
  if (plannerList) { planner = true; add(plannerList, 'Keyword Planner', account.currency); }
  else if (dfsConfigured()) add(await dfsSiteIdeas(page.url).catch((e) => { notes.push(e.message); return []; }), 'DataForSEO', 'USD');

  // Volume for the agent's own suggestions that the source didn't already return.
  const seeds = [...new Set(jsonArray(seedText.text).map((k) => kwKey(String(k))).filter(usable))];
  const missing = seeds.filter((k) => !metrics.has(k));
  if (missing.length && planner) {
    const m = await plannerMetrics(account.id, missing).catch((e) => { notes.push(`Keyword Planner: ${e.message}`); return new Map(); });
    add([...m].map(([keyword, r]) => ({ keyword, ...r })), 'Keyword Planner', account.currency);
  } else if (missing.length && dfsConfigured()) add(await dfsVolume(missing).catch((e) => { notes.push(e.message); return []; }), 'DataForSEO', 'USD');
  if (!planner && !dfsConfigured()) notes.push('No volume source available yet: add DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD in Vercel, or wait for Basic access.');

  // Agent 2 judges intent and fit; send the strongest 200 by volume plus every agent seed.
  const byVolume = [...metrics.values()].filter((r) => usable(kwKey(r.keyword))).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).slice(0, 200).map((r) => kwKey(r.keyword));
  const candidates = [...new Set([...seeds, ...byVolume])];
  const judged = await ask(CLASSIFY, `${pageBrief({ ...page, text: page.text.slice(0, 3000) })}\n\nCandidates:\n${candidates.join('\n')}`, 6000);
  return { page, notes, rows: mergeIdeas(jsonArray(judged.text), metrics), model: judged.model, checked: candidates.length };
}
