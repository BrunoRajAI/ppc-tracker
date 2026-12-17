import Link from 'next/link';
import Header, { Delta, ErrorBox } from './header.js';
import AiSummary, { aiHref } from './ai.js';
import DataList from './datalist.js';
import { compact } from '../lib/ai.js';
import { TYPES } from '../lib/reports.js';
import { delta, keywordFlags, kwKey, money, num, pct } from '../lib/rules.js';
import { isDate, listDates, loadDay } from '../lib/store.js';

export const dynamic = 'force-dynamic';

function byCampaign(kws, plan) {
  const m = new Map();
  for (const k of kws) {
    const c = m.get(k.campaign) || { name: k.campaign, cost: 0, clicks: 0, conv: 0, impr: 0, keywords: 0, flagged: 0, currency: k.currency };
    c.cost += k.cost || 0; c.clicks += k.clicks || 0; c.conv += k.conv || 0; c.impr += k.impr || 0; c.keywords++;
    if (keywordFlags(k, plan.get(kwKey(k.keyword))).length) c.flagged++;
    m.set(k.campaign, c);
  }
  return m;
}

export default async function Dashboard({ searchParams }) {
  const sp = await searchParams;
  let dates = [], date, day, prev, error;
  try {
    dates = await listDates();
    date = isDate(sp.date) && dates.includes(sp.date) ? sp.date : dates[0];
    [day, prev] = await Promise.all([loadDay(date), loadDay(dates[dates.indexOf(date) + 1])]);
  } catch (e) { error = e; }
  const today = new Date().toISOString().slice(0, 10);

  const plan = new Map((day?.planner || []).map((p) => [kwKey(p.keyword), p]));
  const camps = [...byCampaign(day?.keywords || [], plan).values()].sort((a, b) => b.cost - a.cost);
  const prevCamps = byCampaign(prev?.keywords || [], new Map());
  const prevAuction = new Map((prev?.auction || []).map((a) => [a.domain, a]));
  const cur = camps[0]?.currency;
  const sum = (k) => camps.reduce((s, c) => s + c[k], 0);
  // shortcut: a campaign-segmented Auction insights export collapses to one row per domain; per-campaign rows show on the campaign page.
  const auction = [...new Map((day?.auction || []).map((a) => [a.domain, a])).values()];

  return (
    <>
      <Header dates={dates} date={date} />
      <main className="wrap">
        {sp.msg && <p className={sp.msg.startsWith('Saved') ? 'ok' : 'error'} role="status">{sp.msg}</p>}
        {error && <ErrorBox error={error} />}

        <form method="post" action="/api/upload" encType="multipart/form-data" className="upload">
          <strong>Add today’s Google Ads exports</strong>
          <label>Date <input type="date" name="date" defaultValue={today} required /></label>
          <label className="file">Files <input type="file" name="files" multiple required accept=".csv,.tsv,.txt" /></label>
          <button type="submit">Upload</button>
          <details>
            <summary>Which files?</summary>
            <ol>
              <li><b>Keywords report</b> — Google Ads → Campaigns → Keywords → Search keywords → Download → CSV. Include columns: Campaign, Ad group, Max. CPC, Clicks, Impr., Cost, Avg. CPC, Conversions, Search impr. share, Search lost IS (rank), Quality Score.</li>
              <li><b>Keyword Planner</b> — Tools → Keyword Planner → Get search volume and forecasts → paste your keywords → Historical metrics → Download. Gives monthly volume and top-of-page bid range.</li>
              <li><b>Auction insights</b> — Campaigns → Auction insights → Download → CSV. Gives competitor domains and how often they beat you.</li>
            </ol>
            <p className="muted">Drop any or all of them; re-uploading for the same date replaces that report.</p>
          </details>
        </form>

        {date && (
          <div className="status">
            <span>Showing <b>{date}</b>{dates[dates.indexOf(date) + 1] ? ` · changes vs ${dates[dates.indexOf(date) + 1]}` : ''}</span>
            {Object.entries(TYPES).map(([t, label]) => <span key={t} className={`chip${day[t].length ? ' have' : ''}`}>{day[t].length ? '✓' : '○'} {label}</span>)}
          </div>
        )}

        {camps.length > 0 && (
          <>
            <section className="kpis">
              <div><span>Spend</span><b>{money(sum('cost'), cur)}</b></div>
              <div><span>Clicks</span><b>{num(sum('clicks'))}</b></div>
              <div><span>Conversions</span><b>{num(sum('conv'))}</b></div>
              <div><span>Avg CPC</span><b>{sum('clicks') ? money(sum('cost') / sum('clicks'), cur) : '—'}</b></div>
              <div><span>Keywords to review</span><b>{sum('flagged')}</b></div>
            </section>
            <AiSummary on={sp.ai === '1'} href={aiHref(sp)} topic={`Google Ads campaigns for ${date}${dates[dates.indexOf(date) + 1] ? `, previous upload ${dates[dates.indexOf(date) + 1]}` : ''}. Competitors are from Auction insights.`}
              facts={{ campaigns: compact(camps.map((c) => ({ ...c, prevCost: prevCamps.get(c.name)?.cost, prevConv: prevCamps.get(c.name)?.conv }))), competitors: compact(auction, 15), currency: cur }} />
            <h2>Campaigns</h2>
            <DataList rows={camps} rowKey={(c) => c.name} cols={[
              { label: 'Campaign', l: true, cell: (c) => <Link href={`/campaign/${encodeURIComponent(c.name)}?date=${date}`}>{c.name}</Link> },
              { label: 'Spend', cell: (c) => <>{money(c.cost, cur)}<Delta d={delta(c.cost, prevCamps.get(c.name)?.cost)} fmt={(v) => money(v, cur)} good="down" /></> },
              { label: 'Clicks', cell: (c) => num(c.clicks) },
              { label: 'Conv', cell: (c) => <>{num(c.conv)}<Delta d={delta(c.conv, prevCamps.get(c.name)?.conv)} fmt={num} /></> },
              { label: 'Avg CPC', cell: (c) => (c.clicks ? money(c.cost / c.clicks, cur) : '—') },
              { label: 'Keywords', cell: (c) => c.keywords },
              { label: 'To review', title: 'Keywords with at least one flag', cell: (c) => <span className={c.flagged ? 'warn' : ''}>{c.flagged}</span> },
            ]} />
          </>
        )}

        {auction.length > 0 && (
          <>
            <h2>Competitors <span className="muted">— Auction insights</span></h2>
            <DataList rows={auction.sort((a, b) => (b.is || 0) - (a.is || 0))} rowKey={(a) => a.domain} rowClass={(a) => (a.domain === 'You' ? 'you' : '')} cols={[
              { label: 'Domain', l: true, cell: (a) => a.domain },
              { label: 'Impr. share', title: 'Share of auctions they showed in', cell: (a) => <>{pct(a.is)}<Delta d={delta(a.is, prevAuction.get(a.domain)?.is)} fmt={pct} good={a.domain === 'You' ? 'up' : 'down'} /></> },
              { label: 'Overlap', title: 'How often they showed when you did', cell: (a) => pct(a.overlap) },
              { label: 'Position above', title: 'How often their ad ranked above yours', cell: (a) => <span className={a.above > 0.5 ? 'warn' : ''}>{pct(a.above)}</span> },
              { label: 'Top of page', cell: (a) => pct(a.top) },
              { label: 'Abs. top', cell: (a) => pct(a.absTop) },
              { label: 'You outrank', title: 'How often you ranked above them', cell: (a) => pct(a.outrank) },
            ]} />
            <p className="muted">Google doesn’t publish competitors’ spend or bids. Impression share and position-above rate are the closest signals of who is outbidding you.</p>
          </>
        )}

        {!error && !camps.length && !auction.length && <p className="empty">No reports yet. Upload a Google Ads Keywords report to see your campaigns.</p>}
      </main>
    </>
  );
}
