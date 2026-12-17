import Header, { ErrorBox } from '../../../header.js';
import LiveFilters, { SetupNeeded } from '../../filters.js';
import { listAccounts, listKeywords, liveConfigured, plannerMetrics, safeId, safeRange } from '../../../../lib/google-ads.js';
import { keywordFlags, kwKey } from '../../../../lib/rules.js';
import AiSummary, { aiHref } from '../../../ai.js';
import KeywordList, { keywordFacts } from '../../../keywords.js';
import { compact } from '../../../../lib/ai.js';
import { latestPlanner } from '../../../../lib/store.js';

export const dynamic = 'force-dynamic';

export default async function LiveCampaign({ params, searchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const range = safeRange(sp.range);
  const campaignId = safeId(id);
  if (!liveConfigured()) return (<><Header active="live" /><main className="wrap"><SetupNeeded /></main></>);
  let accounts = [], account, keywords = [], plan = new Map(), error, planError, planFile;
  try {
    if (!campaignId) throw new Error('Invalid campaign id.');
    accounts = await listAccounts();
    account = accounts.find((a) => a.id === safeId(sp.cid)) || accounts[0];
    keywords = await listKeywords(account.id, campaignId, range);
    // Keyword Planner can be refused on its own (access level); the rest of the page still shows.
    plan = await plannerMetrics(account.id, keywords.map((k) => kwKey(k.keyword))).catch((e) => { planError = e; return null; });
    // Until Google grants Basic access, fall back to the latest uploaded Keyword Planner file.
    if (!plan) { planFile = await latestPlanner().catch(() => null); plan = new Map((planFile?.rows || []).map((p) => [kwKey(p.keyword), p])); }
  } catch (e) { error = e; }
  const cur = account?.currency;
  const rows = keywords.map((k) => { const p = plan.get(kwKey(k.keyword)) || {}; return { k, p, flags: keywordFlags(k, p) }; })
    .sort((a, b) => b.flags.length - a.flags.length || b.k.cost - a.k.cost);

  return (
    <>
      <Header active="live" title={keywords[0]?.campaign || `Campaign ${campaignId}`}>{account && <LiveFilters accounts={accounts} cid={account.id} range={range} action={`/live/campaign/${campaignId}`} />}</Header>
      <main className="wrap">
        {error && <ErrorBox error={error} />}
        {planError && (
          <p className="note">
            {/explorer access|basic or standard/i.test(planError.message)
              ? 'Waiting for Google to approve Basic API access, so Keyword Planner can’t be read live yet. '
              : `Keyword Planner unavailable: ${planError.message} `}
            {planFile ? `Monthly volume and top-of-page bids below come from your Keyword Planner upload of ${planFile.date}.` : 'Meanwhile, upload a Keyword Planner file on the Uploads tab to fill these columns.'}
          </p>
        )}
        {!error && (
          <>
            <AiSummary on={sp.ai === '1'} href={aiHref(sp)} topic={`Keywords in Google Ads campaign "${keywords[0]?.campaign || campaignId}", ${range.replace(/_/g, ' ').toLowerCase()}. Bids marked auto use automated bidding.`}
              facts={{ keywords: compact(keywordFacts(rows)), currency: cur }} />
            <KeywordList rows={rows} cur={cur} rowKey={(r) => `${r.k.adGroup}~${r.k.keyword}~${r.k.match}`} empty="No keywords (Performance Max and Display campaigns have none)." />
          </>
        )}
      </main>
    </>
  );
}
