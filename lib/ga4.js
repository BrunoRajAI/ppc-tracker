// GA4 Data + Admin API, read with the same keyless service account as Google Ads.
// Paid only: every query is filtered to GA4's paid default channel groups.
import { googleToken, liveConfigured, post } from './google-ads.js';

const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
// Preferred: Dashboard OS's agency Google connection, handed over server-to-server (DASHBOARD_OS_URL + PPC_LINK_SECRET).
// Fallback: PPC Tracker's own service account, which needs Viewer access on each GA4 property.
export const viaDashboardOS = () => Boolean(process.env.DASHBOARD_OS_URL && process.env.PPC_LINK_SECRET);
let linked = { token: null, exp: 0 };
async function dashboardToken() {
  if (linked.token && Date.now() < linked.exp) return linked.token;
  const res = await fetch(`${process.env.DASHBOARD_OS_URL.replace(/\/$/, '')}/api/google/ga4-token`, { headers: { 'x-link-secret': process.env.PPC_LINK_SECRET }, cache: 'no-store' });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !d.access_token) {
    const why = { link_not_configured: 'PPC_LINK_SECRET is missing in Dashboard OS', unauthorized: 'PPC_LINK_SECRET differs between the two projects', no_agency_connection: 'Dashboard OS has no agency Google connection — connect Google in the master dashboard', google_refresh_failed: 'the agency Google connection has expired — reconnect Google in the master dashboard' }[d.error];
    throw new Error(`Dashboard OS connection: ${why || d.error || res.status}`);
  }
  linked = { token: d.access_token, exp: Date.now() + (d.expires_in - 120) * 1000 };
  return linked.token;
}
const auth = async () => ({ Authorization: `Bearer ${viaDashboardOS() ? await dashboardToken() : await googleToken(SCOPE)}` });
const ga = (url, body) => auth().then((h) => post(url, body, h)).catch((e) => { throw new Error(`GA4: ${e.message}`); });

export const GA4_RANGES = { 7: 'Last 7 days', 28: 'Last 28 days', 90: 'Last 90 days' };
export const safeDays = (d) => (GA4_RANGES[d] ? Number(d) : 28);
export const safeProperty = (p) => (/^\d{1,15}$/.test(String(p ?? '')) ? String(p) : null);
export const ga4Configured = () => viaDashboardOS() || liveConfigured();

// GA4 default channel groups that are paid media.
export const PAID_CHANNELS = ['Paid Search', 'Paid Social', 'Paid Shopping', 'Paid Video', 'Paid Other', 'Display', 'Cross-network', 'Audio'];
const PAID = { filter: { fieldName: 'sessionDefaultChannelGroup', inListFilter: { values: PAID_CHANNELS } } };

// Complete days only (ends yesterday); previous period is the same length right before it.
export const periods = (days) => ({
  cur: { startDate: `${days}daysAgo`, endDate: 'yesterday' },
  prev: { startDate: `${days * 2}daysAgo`, endDate: `${days + 1}daysAgo` },
});

export async function listProperties() {
  const out = [];
  let pageToken = '';
  do {
    const d = await ga(`https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${pageToken ? `&pageToken=${pageToken}` : ''}`);
    for (const a of d.accountSummaries || []) for (const p of a.propertySummaries || []) out.push({ id: p.property.split('/')[1], name: p.displayName, account: a.displayName });
    pageToken = d.nextPageToken;
  } while (pageToken);
  // GA4_PROPERTY_IDS (optional, comma-separated) limits the menu to the properties the team works on.
  const only = new Set((process.env.GA4_PROPERTY_IDS || '').split(',').map((s) => s.trim()).filter(Boolean));
  return out.filter((p) => !only.size || only.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
}

// GA4 rows → [{ dim: value, metric: number }].
export function toRows(res, dims, metrics) {
  return (res.rows || []).map((r) => Object.fromEntries([
    ...dims.map((d, i) => [d, r.dimensionValues[i].value]),
    ...metrics.map((m, i) => [m, Number(r.metricValues[i].value)]),
  ]));
}

async function report(property, range, dims, metrics, { paid = true, limit = 250, orderBy = metrics[0] } = {}) {
  const res = await ga(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`, {
    dateRanges: [range], dimensions: dims.map((name) => ({ name })), metrics: metrics.map((name) => ({ name })),
    ...(paid ? { dimensionFilter: PAID } : {}), limit, orderBys: orderBy ? [{ desc: true, metric: { metricName: orderBy } }] : undefined,
  });
  return toRows(res, dims, metrics);
}

const KPI = ['sessions', 'engagedSessions', 'engagementRate', 'keyEvents', 'sessionKeyEventRate', 'totalRevenue'];
const ADS = ['advertiserAdCost', 'advertiserAdClicks', 'returnOnAdSpend'];
const PER = ['sessions', 'engagementRate', 'keyEvents', 'sessionKeyEventRate', 'totalRevenue'];

export const sumAds = (rows) => (rows?.length ? { advertiserAdCost: rows.reduce((t, r) => t + r.advertiserAdCost, 0), advertiserAdClicks: rows.reduce((t, r) => t + r.advertiserAdClicks, 0), returnOnAdSpend: null } : null);

export async function paidDashboard(property, days) {
  const { cur, prev } = periods(days);
  // Google Ads cost needs the GA4 ↔ Google Ads link; without it these queries fail or come back empty.
  const ads = (range, dims = []) => report(property, range, dims, ADS, { paid: false, orderBy: dims.length ? 'advertiserAdCost' : null }).catch(() => null);
  const [meta, tNow, tPrev, aNow, aPrev, trendNow, trendPrev, camps, campsPrev, adsCamps, channels, devices, pages] = await Promise.all([
    ga(`https://analyticsadmin.googleapis.com/v1beta/properties/${property}`).catch(() => ({})),
    report(property, cur, [], KPI, { orderBy: null }), report(property, prev, [], KPI, { orderBy: null }),
    ads(cur), ads(prev),
    report(property, cur, ['date'], ['sessions', 'keyEvents'], { orderBy: null, limit: 400 }),
    report(property, prev, ['date'], ['sessions', 'keyEvents'], { orderBy: null, limit: 400 }),
    report(property, cur, ['sessionCampaignName', 'sessionSourceMedium'], PER),
    report(property, prev, ['sessionCampaignName', 'sessionSourceMedium'], PER),
    ads(cur, ['sessionGoogleAdsCampaignName']),
    report(property, cur, ['sessionDefaultChannelGroup'], PER),
    report(property, cur, ['deviceCategory'], PER),
    report(property, cur, ['landingPage'], PER, { limit: 15 }),
  ]);
  const byDate = (rows) => rows.sort((a, b) => a.date.localeCompare(b.date));
  const cost = new Map((adsCamps || []).map((r) => [r.sessionGoogleAdsCampaignName, r]));
  const before = new Map(campsPrev.map((r) => [`${r.sessionCampaignName}|${r.sessionSourceMedium}`, r]));
  return {
    currency: meta.currencyCode || 'USD', timeZone: meta.timeZone,
    totals: { now: tNow[0] || null, prev: tPrev[0] || null },
    // The no-dimension Ads total can come back empty even when the link works; fall back to summing campaign rows.
    ads: { now: aNow?.[0]?.advertiserAdCost ? aNow[0] : sumAds(adsCamps), prev: aPrev?.[0] || null, linked: Boolean(aNow?.[0]?.advertiserAdCost || adsCamps?.some((r) => r.advertiserAdCost)) },
    trend: { now: byDate(trendNow), prev: byDate(trendPrev) },
    campaigns: camps.map((r) => ({ ...r, prev: before.get(`${r.sessionCampaignName}|${r.sessionSourceMedium}`) || null, ads: cost.get(r.sessionCampaignName) || null })),
    channels, devices, pages,
  };
}

// % change; null when there is nothing to compare against.
export const change = (now, prev) => (now == null || prev == null || prev === 0 ? null : (now - prev) / prev);
