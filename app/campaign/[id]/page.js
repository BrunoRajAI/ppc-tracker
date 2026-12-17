import Header, { ErrorBox } from '../../header.js';
import AiSummary, { aiHref } from '../../ai.js';
import DataList from '../../datalist.js';
import KeywordList, { keywordFacts } from '../../keywords.js';
import { compact } from '../../../lib/ai.js';
import { keywordFlags, kwKey, pct } from '../../../lib/rules.js';
import { isDate, listDates, loadDay } from '../../../lib/store.js';

export const dynamic = 'force-dynamic';

export default async function Campaign({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const name = decodeURIComponent(id);
  let dates = [], date, day, prev, error;
  try {
    dates = await listDates();
    date = isDate(sp.date) && dates.includes(sp.date) ? sp.date : dates[0];
    [day, prev] = await Promise.all([loadDay(date), loadDay(dates[dates.indexOf(date) + 1])]);
  } catch (e) { error = e; }

  const plan = new Map((day?.planner || []).map((p) => [kwKey(p.keyword), p]));
  const key = (k) => `${k.adGroup}~${kwKey(k.keyword)}~${k.match}`;
  const before = new Map((prev?.keywords || []).filter((k) => k.campaign === name).map((k) => [key(k), k]));
  const rows = (day?.keywords || []).filter((k) => k.campaign === name)
    .map((k) => { const p = plan.get(kwKey(k.keyword)) || {}; return { k, p, b: before.get(key(k)), flags: keywordFlags(k, p) }; })
    .sort((a, b) => b.flags.length - a.flags.length || (b.k.cost || 0) - (a.k.cost || 0));
  const auction = (day?.auction || []).filter((a) => a.campaign === name);
  const cur = rows[0]?.k.currency;

  return (
    <>
      <Header dates={dates} date={date} action={`/campaign/${encodeURIComponent(name)}`} title={name} />
      <main className="wrap">
        {error && <ErrorBox error={error} />}
        <h2>Keywords <span className="muted">— flagged rows first{prev?.keywords?.length ? `, ▲▼ vs ${dates[dates.indexOf(date) + 1]}` : ''}</span></h2>
        {!plan.size && rows.length > 0 && <p className="note">Upload a Keyword Planner download for {date} to fill in volume and top-of-page bids.</p>}
        <AiSummary on={sp.ai === '1'} href={aiHref(sp)} topic={`Keywords in Google Ads campaign "${name}" on ${date}. Bids marked auto use automated bidding.`}
          facts={{ keywords: compact(keywordFacts(rows)), competitors: compact(auction, 15), currency: cur }} />
        <KeywordList rows={rows} cur={cur} rowKey={(r) => key(r.k)} empty={`No keywords for this campaign on ${date || 'this date'}.`} />

        {auction.length > 0 && (
          <>
            <h2>Competitors in this campaign</h2>
            <DataList rows={auction} rowKey={(a) => a.domain} rowClass={(a) => (a.domain === 'You' ? 'you' : '')} cols={[
              { label: 'Domain', l: true, cell: (a) => a.domain },
              { label: 'Impr. share', cell: (a) => pct(a.is) },
              { label: 'Overlap', cell: (a) => pct(a.overlap) },
              { label: 'Position above', cell: (a) => <span className={a.above > 0.5 ? 'warn' : ''}>{pct(a.above)}</span> },
              { label: 'Top of page', cell: (a) => pct(a.top) },
              { label: 'You outrank', cell: (a) => pct(a.outrank) },
            ]} />
          </>
        )}
      </main>
    </>
  );
}
