import { Suspense } from 'react';
import Header, { ErrorBox } from '../header.js';
import DataList from '../datalist.js';
import TrendChart from '../chart.js';
import AiSummary, { aiHref } from '../ai.js';
import { compact } from '../../lib/ai.js';
import { GA4_RANGES, PAID_CHANNELS, change, ga4Configured, listProperties, paidDashboard, safeDays, safeProperty, viaDashboardOS } from '../../lib/ga4.js';
import { money, num, pct } from '../../lib/rules.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const SA = process.env.GCP_SERVICE_ACCOUNT;

// Calendar days in the property's time zone, oldest first; k days ago for k = from..to.
const dayList = (from, to, tz) => {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC' });
  return Array.from({ length: from - to + 1 }, (_, i) => f.format(Date.now() - (from - i) * 864e5).replace(/-/g, ''));
};
const label = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
const nice = (d) => new Date(`${label(d)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const TOP = 10;

// ▲▼ % change vs the previous period; `good` says which direction is good.
const Chg = ({ now, prev, good = 'up', min = 0 }) => {
  if (prev != null && prev < min) return null;
  const c = change(now, prev);
  if (c == null || !Number.isFinite(c) || Math.abs(c) < 0.0005) return null;
  return <small className={(c > 0) === (good === 'up') ? 'up' : 'down'}> {c > 0 ? '▲' : '▼'} {Math.abs(c * 100).toFixed(1)}%</small>;
};

const SetupGA4 = ({ error }) => (
  <div className="note" role="alert">
    <strong>GA4 isn’t reachable yet.</strong>
    {error && <span>{error.message}</span>}
    {viaDashboardOS()
      ? <span>This tab reads GA4 through the Dashboard OS agency Google connection. Check that Google is connected in the Dashboard OS master dashboard.</span>
      : <span>Set DASHBOARD_OS_URL and PPC_LINK_SECRET in Vercel to read GA4 through the Dashboard OS agency connection, or give {SA || 'the PPC Tracker service account'} Viewer access on each GA4 property.</span>}
  </div>
);

async function Dashboard({ property, days, sp }) {
  let d;
  try { d = await paidDashboard(property.id, days); } catch (e) { return <ErrorBox error={e} />; }
  const cur = d.currency;
  const m = (v) => money(v, cur);
  const t = d.totals.now, p = d.totals.prev || {};
  const a = d.ads.now, ap = d.ads.prev || {};

  if (!t?.sessions) return <p className="empty">No paid traffic recorded in {property.name} for {GA4_RANGES[days].toLowerCase()}. Paid means GA4 channel groups: {PAID_CHANNELS.join(', ')}.</p>;

  const curDays = dayList(days, 1, d.timeZone), prevDays = dayList(days * 2, days + 1, d.timeZone);
  const series = (rows, dates, key) => { const by = new Map(rows.map((r) => [r.date, r[key]])); return dates.map((x) => by.get(x) ?? 0); };
  const campaigns = d.campaigns.map((c) => ({ ...c, key: `${c.sessionCampaignName}|${c.sessionSourceMedium}` }));
  const hasRevenue = t.totalRevenue > 0; // lead-gen sites record no revenue: hide Revenue/ROAS instead of showing $0.00 and —
  const shown = sp.campaigns === 'all' ? campaigns : campaigns.slice(0, TOP);
  const allHref = `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, String(v)])), campaigns: sp.campaigns === 'all' ? 'top' : 'all' })}`;
  // Cost per key event only over Google Ads campaigns, since ad cost covers Google Ads only.
  const cpk = (cost, ev) => (d.ads.linked && cost && ev ? cost / ev : null);
  const adsKeyEvents = campaigns.filter((c) => c.ads).reduce((s, c) => s + c.keyEvents, 0);
  const csv = [['Campaign', 'Source / medium', 'Sessions', 'Sessions prev', 'Engagement rate', 'Key events', 'Key events prev', 'Key event rate', 'Revenue', 'Ad cost', 'Cost per key event', 'ROAS'],
    ...campaigns.map((c) => [c.sessionCampaignName, c.sessionSourceMedium, c.sessions, c.prev?.sessions ?? '', c.engagementRate, c.keyEvents, c.prev?.keyEvents ?? '', c.sessionKeyEventRate, c.totalRevenue, c.ads?.advertiserAdCost ?? '', cpk(c.ads?.advertiserAdCost, c.keyEvents) ?? '', c.ads?.returnOnAdSpend ?? ''])]
    .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const per = (label, rows, dim) => (
    <div>
      <h2>{label}</h2>
      <DataList compact rows={rows} rowKey={(r) => r[dim]} empty="No paid sessions." cols={[
        { label, l: true, cell: (r) => <span className="clip" title={r[dim]}>{r[dim] || '(not set)'}</span> },
        { label: 'Sessions', cell: (r) => num(r.sessions) },
        { label: 'Key events', cell: (r) => num(r.keyEvents) },
        { label: 'Rate', title: 'Key event rate', cell: (r) => pct(r.sessionKeyEventRate) },
      ]} />
    </div>
  );

  return (
    <>
      <p className="status meta">
        <span><b>{nice(curDays[0])} – {nice(curDays.at(-1))}</b> vs previous {days} days</span><span>Paid channels only</span><span>Live GA4{viaDashboardOS() ? ' · Dashboard OS connection' : ''}</span>
      </p>
      {!d.ads.linked && <p className="note">Ad cost and ROAS need this GA4 property linked to Google Ads (GA4 Admin → Product links → Google Ads links). Until then those columns show —.</p>}
      <section className="kpis even" style={{ '--n': hasRevenue ? 4 : 6 }}>
        <div><span>Paid sessions</span><b>{num(t.sessions)}</b><Chg now={t.sessions} prev={p.sessions} /></div>
        <div><span>Engagement rate</span><b>{pct(t.engagementRate)}</b><Chg now={t.engagementRate} prev={p.engagementRate} /></div>
        <div><span>Key events</span><b>{num(t.keyEvents)}</b><Chg now={t.keyEvents} prev={p.keyEvents} /></div>
        <div><span>Key event rate</span><b>{pct(t.sessionKeyEventRate)}</b><Chg now={t.sessionKeyEventRate} prev={p.sessionKeyEventRate} /></div>
        <div><span>Google Ads cost</span><b>{d.ads.linked ? m(a.advertiserAdCost) : '—'}</b>{d.ads.linked && <Chg now={a.advertiserAdCost} prev={ap.advertiserAdCost} good="down" />}</div>
        <div><span>Cost / key event</span><b>{cpk(a?.advertiserAdCost, adsKeyEvents) == null ? '—' : m(cpk(a.advertiserAdCost, adsKeyEvents))}</b></div>
        {hasRevenue && <div><span>Revenue</span><b>{m(t.totalRevenue)}</b><Chg now={t.totalRevenue} prev={p.totalRevenue} /></div>}
        {hasRevenue && <div><span>ROAS</span><b>{d.ads.linked && a.returnOnAdSpend ? `${a.returnOnAdSpend.toFixed(2)}×` : '—'}</b>{d.ads.linked && <Chg now={a.returnOnAdSpend} prev={ap.returnOnAdSpend} />}</div>}
      </section>

      <AiSummary on={sp.ai === '1'} href={aiHref(sp)}
        topic={`GA4 paid traffic for property "${property.name}", ${GA4_RANGES[days].toLowerCase()} vs the previous ${days} days. Rates are fractions. Key events are GA4 conversions. Ad cost is Google Ads only.`}
        facts={{ currency: cur, days, totals: compact([t, p].map((x, i) => ({ period: i ? 'previous' : 'current', ...x }))), ads: d.ads.linked ? compact([a, ap].map((x, i) => ({ period: i ? 'previous' : 'current', ...x }))) : 'not linked',
          campaigns: compact(campaigns.map((c) => ({ campaign: c.sessionCampaignName, sourceMedium: c.sessionSourceMedium, sessions: c.sessions, sessionsPrev: c.prev?.sessions, keyEvents: c.keyEvents, keyEventsPrev: c.prev?.keyEvents, keyEventRate: c.sessionKeyEventRate, engagementRate: c.engagementRate, revenue: c.totalRevenue, adCost: c.ads?.advertiserAdCost, costPerKeyEvent: cpk(c.ads?.advertiserAdCost, c.keyEvents), roas: c.ads?.returnOnAdSpend })), 30),
          channels: compact(d.channels, 10) }} />

      <div className="charts">
        <TrendChart title="Paid sessions per day" labels={curDays.map(label)} now={series(d.trend.now, curDays, 'sessions')} prev={series(d.trend.prev, prevDays, 'sessions')} fmt={num} />
        <TrendChart title="Key events per day" labels={curDays.map(label)} now={series(d.trend.now, curDays, 'keyEvents')} prev={series(d.trend.prev, prevDays, 'keyEvents')} fmt={num} />
      </div>

      <div className="section-head">
        <h2>Campaigns <span className="muted">— by paid sessions, ▲▼ vs previous {days} days</span></h2>
        <a className="btn tonal" href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download={`paid-campaigns-${property.id}-${days}d.csv`}>Download CSV</a>
      </div>
      <DataList rows={shown} rowKey={(c) => c.key} empty="No paid campaigns." cols={[
        { label: 'Campaign', l: true, cell: (c) => <><span className="kw">{c.sessionCampaignName}</span><span className="sub why">{c.sessionSourceMedium}</span></> },
        { label: 'Sessions', cell: (c) => <>{num(c.sessions)}<Chg now={c.sessions} prev={c.prev?.sessions} min={20} /></> },
        { label: 'Engagement', cell: (c) => pct(c.engagementRate) },
        { label: 'Key events', cell: (c) => <>{num(c.keyEvents)}<Chg now={c.keyEvents} prev={c.prev?.keyEvents} min={10} /></> },
        { label: 'Key event rate', cell: (c) => <span className={c.sessions >= 50 && !c.keyEvents ? 'warn' : ''}>{pct(c.sessionKeyEventRate)}</span> },
        ...(hasRevenue ? [{ label: 'Revenue', cell: (c) => m(c.totalRevenue) }] : []),
        { label: 'Ad cost', title: 'Google Ads cost (needs the GA4 ↔ Google Ads link)', cell: (c) => (c.ads ? m(c.ads.advertiserAdCost) : '—') },
        { label: 'Cost / key event', title: 'Google Ads cost ÷ key events', cell: (c) => (c.ads?.advertiserAdCost && !c.keyEvents ? <span className="warn">No key events</span> : cpk(c.ads?.advertiserAdCost, c.keyEvents) == null ? '—' : m(cpk(c.ads.advertiserAdCost, c.keyEvents))) },
        ...(hasRevenue ? [{ label: 'ROAS', title: 'Revenue ÷ Google Ads cost', cell: (c) => (c.ads?.returnOnAdSpend ? `${c.ads.returnOnAdSpend.toFixed(2)}×` : '—') }] : []),
      ]} />
      {campaigns.length > TOP && <p className="more"><a href={allHref}>{sp.campaigns === 'all' ? `Show top ${TOP} only` : `Show all ${campaigns.length} campaigns`}</a></p>}

      <div className="grid3 breakdowns">
        {per('Channel', d.channels, 'sessionDefaultChannelGroup')}
        {per('Device', d.devices, 'deviceCategory')}
        {per('Landing page', d.pages.slice(0, 10), 'landingPage')}
      </div>

      <details className="defs">
        <summary>Definitions and sources</summary>
        <dl>
          <dt>Paid</dt><dd>Sessions whose GA4 default channel group is {PAID_CHANNELS.join(', ')}.</dd>
          <dt>Sessions</dt><dd>GA4 <code>sessions</code>, totals from a query without dimensions (GA4 counts are estimates, so table rows may not add up exactly).</dd>
          <dt>Engagement rate</dt><dd>GA4 <code>engagementRate</code>: engaged sessions ÷ sessions.</dd>
          <dt>Key events</dt><dd>GA4 <code>keyEvents</code>: all events marked as key events (conversions) in the property.</dd>
          <dt>Key event rate</dt><dd>GA4 <code>sessionKeyEventRate</code>: share of sessions with at least one key event.</dd>
          <dt>Revenue</dt><dd>GA4 <code>totalRevenue</code> in {cur}.</dd>
          <dt>Cost / key event</dt><dd>Google Ads cost ÷ key events, over Google Ads campaigns only. The main efficiency number for lead-generation sites without revenue.</dd>
          <dt>Ad cost, ROAS</dt><dd>GA4 <code>advertiserAdCost</code> and <code>returnOnAdSpend</code>, Google Ads only, available when the property is linked to Google Ads.</dd>
          <dt>▲▼ change</dt><dd>Shown when the previous value is large enough to compare (campaigns: 20+ sessions, 10+ key events), so tiny bases don't produce misleading percentages.</dd>
          <dt>Periods</dt><dd>Complete days ending yesterday in the property time zone ({d.timeZone || 'unknown'}); compared with the same number of days immediately before. % change is shown only when the previous value is above zero.</dd>
        </dl>
      </details>
    </>
  );
}

export default async function Paid({ searchParams }) {
  const sp = await searchParams;
  const days = safeDays(sp.days);
  if (!ga4Configured()) return (<><Header active="paid" /><main className="wrap"><SetupGA4 /></main></>);
  let properties = [], error;
  try { properties = await listProperties(); } catch (e) { error = e; }
  const property = properties.find((p) => p.id === safeProperty(sp.property)) || properties[0];
  return (
    <>
      <Header active="paid" title={properties.length === 1 ? property.name.replace(/^https?:\/\//, '') : undefined}>
        {properties.length > 0 && (
          <form method="get" action="/paid" className="filters">
            {properties.length > 1 ? (
              <select name="property" defaultValue={property.id} aria-label="GA4 property">
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.account})</option>)}
              </select>
            ) : <input type="hidden" name="property" value={property.id} />}
            <select name="days" defaultValue={days} aria-label="Date range">
              {Object.entries(GA4_RANGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button type="submit">Apply</button>
          </form>
        )}
      </Header>
      <main className="wrap">
        {(error || !property) ? <SetupGA4 error={error} /> : (
          <Suspense key={`${property.id}-${days}-${sp.ai}`} fallback={<p className="note" role="status">Loading paid performance from GA4…</p>}>
            <Dashboard property={property} days={days} sp={sp} />
          </Suspense>
        )}
      </main>
    </>
  );
}
