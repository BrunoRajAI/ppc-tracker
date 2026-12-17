// Live Google Ads API (REST) with keyless auth: Vercel's OIDC token → Google STS (Workload Identity Federation)
// → short-lived token for a service account that is a Read-only user in Google Ads. No keys, no sign-in.
// Rows are returned in the same shape as the uploaded Keywords report, so rules.js and the pages reuse them.
import { getVercelOidcToken } from '@vercel/oidc';

const BASE = `https://googleads.googleapis.com/${process.env.GOOGLE_ADS_API_VERSION || 'v26'}`;
export const RANGES = ['YESTERDAY', 'LAST_7_DAYS', 'LAST_14_DAYS', 'LAST_30_DAYS', 'THIS_MONTH', 'LAST_MONTH'];
export const safeRange = (r) => (RANGES.includes(r) ? r : 'LAST_7_DAYS');
export const safeId = (id) => { const s = String(id ?? '').replace(/-/g, ''); return /^\d{1,20}$/.test(s) ? s : null; };
export const liveConfigured = () => Boolean(process.env.GCP_WIF_AUDIENCE && process.env.GCP_SERVICE_ACCOUNT && process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID);

export async function post(url, body, headers = {}) {
  const res = await fetch(url, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error?.details?.[0]?.errors?.[0]?.message || data.error_description || data.error?.message || data.error || res.statusText;
    throw Object.assign(new Error(String(msg)), { status: res.status });
  }
  return data;
}

// One keyless chain for every Google API the app reads (Ads, GA4); tokens cached per scope.
const cached = new Map();
export async function googleToken(scope = 'https://www.googleapis.com/auth/adwords') {
  const hit = cached.get(scope);
  if (hit && Date.now() < hit.exp) return hit.token;
  const oidc = await getVercelOidcToken().catch((e) => { throw new Error(`Vercel OIDC token unavailable (${e.message}). Turn on OIDC Federation for the project.`); });
  const sts = await post('https://sts.googleapis.com/v1/token', {
    grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
    audience: process.env.GCP_WIF_AUDIENCE,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
    subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
    subjectToken: oidc,
  }).catch((e) => { throw new Error(`Google STS refused the Vercel token: ${e.message}. Check the pool provider's issuer, audience and condition.`); });
  const sa = await post(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(process.env.GCP_SERVICE_ACCOUNT)}:generateAccessToken`,
    { scope: [scope], lifetime: '3600s' }, { Authorization: `Bearer ${sts.access_token}` })
    .catch((e) => { throw new Error(`Could not act as ${process.env.GCP_SERVICE_ACCOUNT}: ${e.message}. Grant the pool "Workload Identity User" on that service account and enable the IAM Service Account Credentials API.`); });
  cached.set(scope, { token: sa.accessToken, exp: Date.parse(sa.expireTime) - 60_000 });
  return sa.accessToken;
}
const accessToken = () => googleToken();

async function search(cid, query) {
  const rows = [];
  let pageToken;
  do {
    const data = await post(`${BASE}/customers/${cid}/googleAds:search`, { query, pageToken },
      { Authorization: `Bearer ${await accessToken()}`, 'login-customer-id': safeId(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID) })
      .catch((e) => { throw new Error(`Google Ads API: ${e.message}`); });
    rows.push(...(data.results || []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return rows;
}

const M = (v) => (v == null ? null : Number(v) / 1e6); // micros → currency units
const MANUAL_BIDDING = new Set(['MANUAL_CPC', 'ENHANCED_CPC']);
const N = (v) => (v == null ? null : Number(v));
const METRICS = 'metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions, metrics.average_cpc, metrics.search_impression_share, metrics.search_rank_lost_impression_share';
const metrics = (m = {}) => ({ cost: M(m.costMicros) ?? 0, clicks: N(m.clicks) ?? 0, impr: N(m.impressions) ?? 0, conv: N(m.conversions) ?? 0, avgCpc: M(m.averageCpc), is: N(m.searchImpressionShare), lostRank: N(m.searchRankLostImpressionShare) });

export async function listAccounts() {
  const rows = await search(safeId(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID), `SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code
    FROM customer_client WHERE customer_client.manager = false AND customer_client.status = 'ENABLED'`);
  // GOOGLE_ADS_ACCOUNT_IDS (optional, comma-separated) limits the tracker to the accounts the team works on.
  const only = new Set((process.env.GOOGLE_ADS_ACCOUNT_IDS || '').split(',').map(safeId).filter(Boolean));
  return rows.map((r) => ({ id: r.customerClient.id, name: r.customerClient.descriptiveName || r.customerClient.id, currency: r.customerClient.currencyCode }))
    .filter((a) => !only.size || only.has(a.id))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Date-filtered metric queries drop rows with no activity, so list entities first and attach metrics by id.
export async function listCampaigns(cid, range) {
  const [base, stats] = await Promise.all([
    search(cid, `SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign_budget.amount_micros FROM campaign WHERE campaign.status != 'REMOVED' ORDER BY campaign.name`),
    search(cid, `SELECT campaign.id, ${METRICS} FROM campaign WHERE campaign.status != 'REMOVED' AND segments.date DURING ${safeRange(range)}`),
  ]);
  const m = new Map(stats.map((r) => [r.campaign.id, r.metrics]));
  // Enabled first; the API already returns each group A-Z (stable sort keeps it).
  return base.map((r) => ({ id: r.campaign.id, name: r.campaign.name, status: r.campaign.status, type: r.campaign.advertisingChannelType, budget: M(r.campaignBudget?.amountMicros), ...metrics(m.get(r.campaign.id)) }))
    .sort((a, b) => (b.status === 'ENABLED') - (a.status === 'ENABLED'));
}

export async function listKeywords(cid, campaignId, range) {
  const key = (r) => `${r.adGroup.id}~${r.adGroupCriterion.criterionId}`;
  const [base, stats] = await Promise.all([
    search(cid, `SELECT campaign.name, campaign.bidding_strategy_type, ad_group.id, ad_group.name, ad_group_criterion.criterion_id, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type,
        ad_group_criterion.status, ad_group_criterion.effective_cpc_bid_micros, ad_group_criterion.quality_info.quality_score
      FROM ad_group_criterion WHERE campaign.id = ${campaignId} AND ad_group_criterion.type = 'KEYWORD'
        AND ad_group_criterion.negative = false AND ad_group_criterion.status != 'REMOVED' AND ad_group.status != 'REMOVED'`),
    search(cid, `SELECT ad_group.id, ad_group_criterion.criterion_id, ${METRICS} FROM keyword_view WHERE campaign.id = ${campaignId} AND segments.date DURING ${safeRange(range)}`),
  ]);
  const m = new Map(stats.map((r) => [key(r), r.metrics]));
  return base.map((r) => {
    const c = r.adGroupCriterion;
    // Under automated bidding Google reports a placeholder bid ($0.01); hide it so it can't trigger the bid flag.
    const autoBid = !MANUAL_BIDDING.has(r.campaign.biddingStrategyType);
    return { campaign: r.campaign.name, adGroup: r.adGroup.name, keyword: c.keyword.text, match: c.keyword.matchType?.toLowerCase(), status: c.status?.toLowerCase(),
      autoBid, maxCpc: autoBid ? null : M(c.effectiveCpcBidMicros), qs: N(c.qualityInfo?.qualityScore), ...metrics(m.get(key(r))) };
  });
}

// Keyword Planner: monthly volume + top-of-page bid range, same fields as the uploaded Planner file.
const plannerTarget = () => ({
  keywordPlanNetwork: 'GOOGLE_SEARCH',
  language: `languageConstants/${process.env.GOOGLE_ADS_LANGUAGE_ID || '1000'}`,
  geoTargetConstants: (process.env.GOOGLE_ADS_GEO_IDS || '2840').split(',').map((g) => `geoTargetConstants/${g.trim()}`),
});
const plannerRow = (k = {}) => ({ volume: N(k.avgMonthlySearches), competition: k.competition?.toLowerCase(), low: M(k.lowTopOfPageBidMicros), high: M(k.highTopOfPageBidMicros) });
const authHeaders = async () => ({ Authorization: `Bearer ${await accessToken()}`, 'login-customer-id': safeId(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID) });

export async function plannerMetrics(cid, keywords) {
  const unique = [...new Set(keywords.map((k) => k.toLowerCase()))];
  const out = new Map();
  for (let i = 0; i < unique.length; i += 10000) {
    const data = await post(`${BASE}/customers/${cid}:generateKeywordHistoricalMetrics`, { keywords: unique.slice(i, i + 10000), ...plannerTarget() }, await authHeaders());
    for (const r of data.results || []) {
      const row = plannerRow(r.keywordMetrics);
      for (const t of [r.text, ...(r.closeVariants || [])]) out.set(t.toLowerCase(), row);
    }
  }
  return out;
}

// Keyword Planner ideas seeded by a landing page URL (Google reads the page itself).
export async function plannerIdeas(cid, url) {
  const data = await post(`${BASE}/customers/${cid}:generateKeywordIdeas`, { urlSeed: { url }, pageSize: 300, ...plannerTarget() }, await authHeaders());
  return (data.results || []).map((r) => ({ keyword: r.text, ...plannerRow(r.keywordIdeaMetrics) }));
}
