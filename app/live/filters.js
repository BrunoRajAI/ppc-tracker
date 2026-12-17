import { RANGES } from '../../lib/google-ads.js';

// Account + date range as a plain GET form, so live views are bookmarkable.
export default function LiveFilters({ accounts, cid, range, action }) {
  return (
    <form method="get" action={action} className="filters">
      <select name="cid" defaultValue={cid} aria-label="Account">
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.id})</option>)}
      </select>
      <select name="range" defaultValue={range} aria-label="Date range">
        {RANGES.map((r) => <option key={r} value={r}>{r.replace(/_/g, ' ').toLowerCase()}</option>)}
      </select>
      <button type="submit">Apply</button>
    </form>
  );
}

export const SetupNeeded = () => (
  <div className="error" role="alert">
    <strong>Live Google Ads isn’t set up yet.</strong><br />
    Add GCP_WIF_AUDIENCE, GCP_SERVICE_ACCOUNT and GOOGLE_ADS_LOGIN_CUSTOMER_ID in Vercel, then redeploy. The Uploads page works meanwhile.
  </div>
);
