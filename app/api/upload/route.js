import { NextResponse } from 'next/server';
import { parseReport, TYPES } from '../../../lib/reports.js';
import { isDate, saveSnapshot } from '../../../lib/store.js';

const MAX = 4 * 1024 * 1024; // Vercel caps request bodies at 4.5 MB

// proxy.js already requires an app session to reach this route.
export async function POST(request) {
  const form = await request.formData();
  const date = String(form.get('date') || '');
  const back = (msg) => NextResponse.redirect(new URL(`/?date=${isDate(date) ? date : ''}&msg=${encodeURIComponent(msg)}`, request.url), 303);
  if (!isDate(date)) return back('Pick a valid date.');
  const files = form.getAll('files').filter((f) => typeof f === 'object' && f.size);
  if (!files.length) return back('Choose at least one file.');

  const done = [];
  for (const f of files) {
    if (f.size > MAX) return back(`${f.name} is over 4 MB. Narrow the date range or columns and export again.`);
    try {
      const { type, rows } = parseReport(await f.arrayBuffer());
      await saveSnapshot(date, type, rows);
      done.push(`${TYPES[type]}: ${rows.length} rows`);
    } catch (e) {
      return back(`${f.name}: ${e.message}${done.length ? ` (saved before it: ${done.join(', ')})` : ''}`);
    }
  }
  return back(`Saved for ${date} — ${done.join(', ')}`);
}
