// DataForSEO Google Ads data: backup volume source while Keyword Planner is unavailable. Paid per request.
const BASE = 'https://api.dataforseo.com/v3/keywords_data/google_ads';
export const dfsConfigured = () => Boolean(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);

async function call(endpoint, task) {
  const res = await fetch(`${BASE}/${endpoint}/live`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`).toString('base64')}`, 'content-type': 'application/json' },
    // Same Google geo IDs as Keyword Planner; shortcut: language fixed to English, add a mapping if non-English markets are needed.
    body: JSON.stringify([{ location_code: Number((process.env.GOOGLE_ADS_GEO_IDS || '2840').split(',')[0]), language_code: 'en', ...task }]),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  const t = data.tasks?.[0];
  if (!res.ok || data.status_code !== 20000 || t?.status_code !== 20000) throw new Error(`DataForSEO: ${t?.status_message || data.status_message || res.statusText}`);
  return (t.result || []).map((r) => ({ keyword: r.keyword, volume: r.search_volume ?? null, competition: r.competition?.toLowerCase() ?? null, low: r.low_top_of_page_bid ?? null, high: r.high_top_of_page_bid ?? null }));
}

export const dfsSiteIdeas = (url) => call('keywords_for_site', { target: url, target_type: 'page', sort_by: 'search_volume' });
export const dfsVolume = (keywords) => call('search_volume', { keywords: keywords.slice(0, 1000) });
