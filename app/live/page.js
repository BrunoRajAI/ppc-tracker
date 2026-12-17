import Link from 'next/link';
import Header, { ErrorBox } from '../header.js';
import LiveFilters, { SetupNeeded } from './filters.js';
import { listAccounts, listCampaigns, liveConfigured, safeId, safeRange } from '../../lib/google-ads.js';
import { money, num, pct } from '../../lib/rules.js';
import AiSummary, { aiHref } from '../ai.js';
import DataList from '../datalist.js';
import { compact } from '../../lib/ai.js';

export const dynamic = 'force-dynamic';

export default async function Live({ searchParams }) {
  const sp = await searchParams;
  const range = safeRange(sp.range);
  if (!liveConfigured()) return (<><Header active="live" /><main className="wrap"><SetupNeeded /></main></>);
  let accounts = [], account, campaigns = [], error;
  try {
    accounts = await listAccounts();
    if (!accounts.length) throw new Error('No enabled client accounts under the manager account.');
    account = accounts.find((a) => a.id === safeId(sp.cid)) || accounts[0];
    campaigns = await listCampaigns(account.id, range);
  } catch (e) { error = e; }
  const cur = account?.currency;
  const sum = (k) => campaigns.reduce((s, c) => s + (c[k] || 0), 0);

  return (
    <>
      <Header active="live">{accounts.length > 0 && <LiveFilters accounts={accounts} cid={account.id} range={range} action="/live" />}</Header>
      <main className="wrap">
        {error && <ErrorBox error={error} />}
        {account && !error && (
          <>
            <section className="kpis">
              <div><span>Spend</span><b>{money(sum('cost'), cur)}</b></div>
              <div><span>Clicks</span><b>{num(sum('clicks'))}</b></div>
              <div><span>Conversions</span><b>{num(sum('conv'))}</b></div>
              <div><span>Avg CPC</span><b>{sum('clicks') ? money(sum('cost') / sum('clicks'), cur) : '—'}</b></div>
              <div><span>Campaigns</span><b>{campaigns.length}</b></div>
            </section>
            <AiSummary on={sp.ai === '1'} href={aiHref(sp)} topic={`Google Ads account "${account.name}", campaigns over ${range.replace(/_/g, ' ').toLowerCase()}.`}
              facts={{ days: { YESTERDAY: 1, LAST_7_DAYS: 7, LAST_14_DAYS: 14, LAST_30_DAYS: 30 }[range], currency: cur,
                campaigns: compact([...campaigns].sort((a, b) => b.cost - a.cost).map(({ id, budget, cost, ...c }) => ({ ...c, dailyBudget: budget, spendForPeriod: cost }))) }} />
            <DataList rows={campaigns} rowKey={(c) => c.id} empty="No campaigns in this account." cols={[
              { label: 'Campaign', l: true, cell: (c) => <Link href={`/live/campaign/${c.id}?cid=${account.id}&range=${range}`}>{c.name}</Link> },
              { label: 'Status', l: true, cell: (c) => <span className={`pill ${c.status}`}>{c.status?.toLowerCase()}</span> },
              { label: 'Type', l: true, cell: (c) => <span className="muted">{c.type?.toLowerCase().replace(/_/g, ' ')}</span> },
              { label: 'Daily budget', cell: (c) => money(c.budget, cur) },
              { label: 'Spend', cell: (c) => money(c.cost, cur) },
              { label: 'Clicks', cell: (c) => num(c.clicks) },
              { label: 'Conv', cell: (c) => num(c.conv) },
              { label: 'Avg CPC', cell: (c) => money(c.avgCpc, cur) },
              { label: 'Impr. share', cell: (c) => pct(c.is) },
              { label: 'Lost (rank)', title: 'Impression share lost to Ad Rank', cell: (c) => <span className={c.lostRank > 0.3 ? 'warn' : ''}>{pct(c.lostRank)}</span> },
            ]} />
          </>
        )}
      </main>
    </>
  );
}
