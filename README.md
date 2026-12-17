<p align="center">
  <img src="docs/images/banner.png" alt="PPC Tracker — Google Ads and GA4 paid-traffic performance in one place" width="100%">
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-14213D?logo=nextdotjs&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-14213D?logo=react&logoColor=white">
  <img alt="Deployed on Vercel" src="https://img.shields.io/badge/Deployed%20on-Vercel-14213D?logo=vercel&logoColor=white">
  <img alt="Google Ads API" src="https://img.shields.io/badge/Google%20Ads-API-C2532B?logo=googleads&logoColor=white">
  <img alt="GA4 Data API" src="https://img.shields.io/badge/GA4-Data%20API-C2532B?logo=googleanalytics&logoColor=white">
  <img alt="Private" src="https://img.shields.io/badge/license-private-5B6478">
</p>

# PPC Tracker

PPC Tracker is an internal tool for PPC specialists. It brings live Google Ads performance, GA4 paid-traffic analytics, keyword research and uploaded Google Ads reports into one signed-in workspace. It flags the keywords and campaigns that need attention.

It is part of the **Marketing Automation OS** and links to [Dashboard OS](https://github.com/BrunoRajAI/dashboard-os).

---

## Features

| Area | What it does |
|---|---|
| **Live** (`/live`) | Pulls campaigns and keywords straight from the Google Ads API for the accounts allowed in `GOOGLE_ADS_ACCOUNT_IDS`, with filters and per-campaign drill-down. |
| **Paid · GA4** (`/paid`) | GA4 performance of paid traffic only: sessions, engagement rate, key events, key event rate, revenue, Google Ads cost and ROAS. Compares 7, 28 or 90 complete days with the same-length period before. Includes daily trend charts, a campaign table, channel, device and landing-page breakdowns, and CSV export. |
| **Keyword ideas** (`/ideas`) | Paste a landing-page URL. The app reads the page, asks an AI model for commercial keywords and runs Keyword Planner ideas in parallel. Search volume comes from Keyword Planner first, with DataForSEO as the fallback. |
| **Uploads** (`/`) | Upload Google Ads exports: the keywords report (CSV), Keyword Planner (UTF-16 TSV) and auction insights (CSV). The report type is detected automatically and each upload is stored as a dated snapshot. |
| **Flags** | Rule-based checks in `lib/rules.js`: bid below the top-of-page low bid, 20 or more clicks with no conversions, more than 30% of impression share lost to rank, and Quality Score of 4 or lower. |
| **AI summary** | An optional plain-language summary of the current view, generated through OpenRouter. |

## Architecture

<p align="center">
  <img src="docs/images/architecture.png" alt="PPC Tracker architecture: browser, Next.js app on Vercel, Google Ads, GA4, Google Cloud IAM, DataForSEO, OpenRouter and Vercel Blob" width="100%">
</p>

- **Keyless Google access.** No Google keys are stored anywhere. Vercel's OIDC token is exchanged for a short-lived Google token through Workload Identity Federation, impersonating a read-only service account.
- **Read-only by design.** The app reads from Google Ads and GA4. It never changes bids, budgets or campaigns.

## Project structure

```text
app/
  live/            Live Google Ads campaigns and keywords
  paid/            Paid · GA4 dashboard
  ideas/           Keyword ideas from a landing-page URL
  campaign/[id]/   Campaign detail from uploaded reports
  api/upload/      Report upload endpoint
lib/
  google-ads.js    Google Ads API client and keyless token chain
  ga4.js           GA4 Data API queries (paid traffic only)
  ideas.js         Keyword-idea pipeline
  dataforseo.js    Search-volume fallback
  reports.js       Parsers for Google Ads exports
  rules.js         Flag rules
  store.js         Snapshot storage (Vercel Blob or local folder)
  ai.js            AI summaries via OpenRouter
proxy.js           Request gate for every route
```

## Getting started

**Requirements:** Node.js 20 or later and a Vercel project for deployment.

```bash
npm install
npm run dev      # http://localhost:3000
```

For local development without Vercel Blob, set `LOCAL_STORE_DIR` to a folder and snapshots are saved there.

### Configuration

All configuration, including credentials, is set in the Vercel project settings (**Project → Settings → Environment Variables**). No keys, secrets or credentials are stored in this repository.

### Google setup

1. Create a service account with read-only access, and add it to the Google Ads manager account.
2. Allow Vercel's OIDC issuer to impersonate the service account through Workload Identity Federation.
3. Enable the **Google Analytics Data API** and **Admin API**, and add the service account as a **Viewer** on each GA4 property.
4. Link GA4 to Google Ads so cost and ROAS can be joined to GA4 sessions.

## Deployment

The app deploys to Vercel as a standard Next.js project. Connect this repository in Vercel, or deploy with the Vercel CLI, and add the environment variables above.

## Notes

- This repository was created from the production Vercel deployment. Test files and `package-lock.json` were not part of that deployment, so they are not included. Run `npm install` to generate a lockfile.
- Competitor spend and bids are not available from any Google source, so the app does not show them.

---

<sub>Marketing Automation OS · Private and internal: not for redistribution.</sub>
