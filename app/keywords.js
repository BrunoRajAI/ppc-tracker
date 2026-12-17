import DataList from './datalist.js';
import { Delta } from './header.js';
import { delta, money, num, pct } from '../lib/rules.js';

// Keyword list shared by the Uploads and Live campaign pages. rows: [{ k, p (planner), b (previous day, optional), flags }]
export default function KeywordList({ rows, cur, rowKey, empty }) {
  const m = (v) => money(v, cur);
  return (
    <DataList cards rows={rows} rowKey={rowKey} empty={empty} rowClass={(r) => (r.flags.length ? 'flagged' : '')} cols={[
      { label: 'Keyword', l: true, cell: ({ k }) => (
        <><span className="kw">{k.keyword}</span>
          <span className="sub">{[k.match, k.adGroup, k.status && !/enabled|eligible/i.test(k.status) ? k.status.toLowerCase() : null].filter(Boolean).join(' · ')}</span></>) },
      { label: 'Your bid', cell: ({ k, b }) => (k.autoBid ? <span className="muted" title="Automated bidding: Google sets the bid per auction">auto</span> : <>{m(k.maxCpc)}<Delta d={delta(k.maxCpc, b?.maxCpc)} fmt={m} /></>) },
      { label: 'Top-of-page bid', title: 'Keyword Planner: top-of-page bid, low–high', cell: ({ p }) => (p.low != null ? `${m(p.low)} – ${m(p.high)}` : '—') },
      { label: 'Monthly volume', title: 'Keyword Planner: average monthly searches', cell: ({ p }) => num(p.volume) },
      { label: 'Competition', cell: ({ p }) => p.competition?.toLowerCase() || '—' },
      { label: 'Avg CPC', cell: ({ k, b }) => <>{m(k.avgCpc)}<Delta d={delta(k.avgCpc, b?.avgCpc)} fmt={m} good="down" /></> },
      { label: 'Spend', cell: ({ k }) => m(k.cost ?? 0) },
      { label: 'Clicks', cell: ({ k }) => num(k.clicks ?? 0) },
      { label: 'Conv', cell: ({ k }) => num(k.conv ?? 0) },
      { label: 'QS', cell: ({ k }) => k.qs ?? '—' },
      { label: 'Impr. share', cell: ({ k, b }) => <>{pct(k.is)}<Delta d={delta(k.is, b?.is)} fmt={pct} /></> },
      { label: 'Lost (rank)', title: 'Impression share lost to Ad Rank', cell: ({ k }) => pct(k.lostRank) },
      { label: 'Flags', l: true, cell: ({ flags }) => (flags.length ? flags.map((f) => <span key={f} className="flag">{f}</span>) : <span className="muted">No issues</span>) },
    ]} />
  );
}

// Facts for the AI summary: flagged and highest-spend keywords first (rows are already sorted that way).
export const keywordFacts = (rows) => rows.map(({ k, p, flags }) => ({ keyword: k.keyword, match: k.match, bid: k.autoBid ? 'auto' : k.maxCpc, cost: k.cost, clicks: k.clicks, conv: k.conv, avgCpc: k.avgCpc, qs: k.qs, is: k.is, lostRank: k.lostRank, volume: p.volume, topBidLow: p.low, topBidHigh: p.high, flags: flags.join('; ') }));
