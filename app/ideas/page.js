import { Suspense } from 'react';
import Header, { ErrorBox } from '../header.js';
import DataList from '../datalist.js';
import { aiConfigured } from '../../lib/ai.js';
import { findIdeas } from '../../lib/ideas.js';
import { safeUrl } from '../../lib/page.js';
import { money, num } from '../../lib/rules.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 120; // page read + two agent calls + volume lookups

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const toCsv = (rows) => [['Keyword', 'Intent', 'Monthly volume', 'Top of page low', 'Top of page high', 'Competition', 'Relevance', 'Why', 'Source'],
  ...rows.map((r) => [r.keyword, r.intent, r.volume, r.low, r.high, r.competition, r.relevance, r.why, r.source])].map((r) => r.map(csvCell).join(',')).join('\n');

async function Results({ url }) {
  let r;
  try { r = await findIdeas(url); } catch (e) { return <ErrorBox error={e} />; }
  const count = (i) => r.rows.filter((x) => x.intent === i).length;
  const host = new URL(r.page.url).hostname.replace(/^www\./, '');
  return (
    <>
      {r.notes.map((n) => <p key={n} className="note">{n}</p>)}
      <section className="kpis">
        <div><span>Keywords kept</span><b>{r.rows.length}</b></div>
        <div><span>Transactional</span><b>{count('transactional')}</b></div>
        <div><span>Commercial</span><b>{count('commercial')}</b></div>
        <div><span>Monthly searches</span><b>{r.rows.some((x) => x.volume != null) ? num(r.rows.reduce((s, x) => s + (x.volume || 0), 0)) : '—'}</b></div>
      </section>
      <div className="status">
        <span>Page read: <b>{r.page.title || r.page.url}</b> · {r.checked} candidates checked by {r.model}</span>
        {r.rows.length > 0 && <a className="btn" href={`data:text/csv;charset=utf-8,${encodeURIComponent(toCsv(r.rows))}`} download={`keywords-${host}.csv`}>Download CSV</a>}
      </div>
      <DataList rows={r.rows} rowKey={(x) => x.keyword} empty="No commercial or transactional keywords matched this page." cols={[
        { label: 'Keyword', l: true, cell: (x) => <><span className="kw">{x.keyword}</span><span className="sub why">{x.why}</span></> },
        { label: 'Intent', l: true, cell: (x) => <span className={`pill ${x.intent}`}>{x.intent}</span> },
        { label: 'Monthly volume', cell: (x) => num(x.volume) },
        { label: 'Top-of-page bid', title: 'Low–high range advertisers paid to show at the top', cell: (x) => (x.low == null && x.high == null ? '—' : `${money(x.low, x.currency)} – ${money(x.high, x.currency)}`) },
        { label: 'Competition', cell: (x) => x.competition || '—' },
        { label: 'Relevance', title: 'How well the page answers this search, judged by the agent (3–5)', cell: (x) => `${x.relevance}/5` },
        { label: 'Volume source', l: true, cell: (x) => <span className="muted">{x.source}</span> },
      ]} />
      <p className="muted">Volume and bids come only from {r.rows.some((x) => x.source === 'DataForSEO') ? 'Keyword Planner / DataForSEO' : 'Keyword Planner'}; “Agent only” rows have no volume data yet. Intent and relevance are the agent’s judgement — review before adding to a campaign.</p>
    </>
  );
}

export default async function Ideas({ searchParams }) {
  const sp = await searchParams;
  const url = sp.url ? safeUrl(sp.url) : null;
  return (
    <>
      <Header active="ideas" />
      <main className="wrap">
        <form method="get" action="/ideas" className="upload">
          <strong>Keyword ideas for a landing page</strong>
          <span className="muted">Paste a page URL. Agents read the page, suggest commercial and transactional keywords that fit it, and look up monthly search volume.</span>
          <label className="grow">URL <input type="url" name="url" defaultValue={sp.url || ''} placeholder="https://example.com/product" required /></label>
          <button type="submit">Find keywords</button>
        </form>
        {!aiConfigured() && <p className="error">Add OPENROUTER_API_KEY in Vercel to use keyword ideas.</p>}
        {sp.url && !url && <p className="error">Enter a public web address, e.g. https://example.com/product.</p>}
        {url && aiConfigured() && (
          <Suspense key={url} fallback={<p className="note" role="status">Agents are reading the page and checking search volume. This takes up to a minute…</p>}>
            <Results url={url} />
          </Suspense>
        )}
      </main>
    </>
  );
}
