// Deterministic keyword flags so the PPC manager only reviews rows that need a decision.
// Thresholds are deliberately simple; tune them here.
export const RULES = {
  minClicksNoConv: 20, // clicks with zero conversions before flagging wasted spend
  rankLostIS: 0.3,     // share of impressions lost to Ad Rank (competitors outbidding / out-QS-ing you)
  lowQS: 4,
};

// kw: Keywords-report row; plan: Keyword Planner row for the same keyword (or {}).
export function keywordFlags(kw, plan = {}) {
  const flags = [];
  if (kw.maxCpc != null && plan.low != null && kw.maxCpc < plan.low) flags.push('Bid below top-of-page (low)');
  if (kw.clicks >= RULES.minClicksNoConv && !kw.conv) flags.push(`${kw.clicks} clicks, 0 conv`);
  if (kw.lostRank > RULES.rankLostIS) flags.push('Losing auctions on rank');
  if (kw.qs != null && kw.qs <= RULES.lowQS) flags.push(`QS ${kw.qs}`);
  return flags;
}

// Strips Google Ads' match-type punctuation so "[vending machine]" joins Planner's "vending machine".
export const kwKey = (k) => String(k || '').toLowerCase().replace(/^[+"[]+|["\]]+$/g, '').replace(/\+/g, '').trim();

export const money = (v, currency = 'USD') => {
  if (v == null) return '—';
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 2 }).format(v); }
  catch { return Number(v).toFixed(2); } // unknown currency code in an export
};
export const pct = (v) => (v == null ? '—' : `${(Number(v) * 100).toFixed(1)}%`);
export const num = (v) => (v == null ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 1 }));
// Day-over-day change, shown only when there is a previous value to compare to.
export const delta = (now, prev) => (now == null || prev == null || now === prev ? null : now - prev);
