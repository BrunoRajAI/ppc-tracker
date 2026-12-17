// One file per (day, report type): snap/2026-11-24/keywords.json. Re-uploading the same day replaces it.
// Private Vercel Blob in production; a plain folder when LOCAL_STORE_DIR is set (local dev and tests).
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { get, list, put } from '@vercel/blob';
import { TYPES } from './reports.js';

export const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const LOCAL = () => process.env.LOCAL_STORE_DIR;

const io = {
  async write(path, text) {
    if (LOCAL()) { await mkdir(dirname(join(LOCAL(), path)), { recursive: true }); return writeFile(join(LOCAL(), path), text); }
    need();
    await put(path, text, { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json' });
  },
  async read(path) {
    if (LOCAL()) return readFile(join(LOCAL(), path), 'utf8').catch(() => null);
    need();
    const res = await get(path, { access: 'private', useCache: false }).catch(() => null);
    return res?.statusCode === 200 ? new Response(res.stream).text() : null;
  },
  async dirs() {
    if (LOCAL()) return readdir(join(LOCAL(), 'snap')).catch(() => []);
    need();
    const out = new Set();
    let cursor;
    do {
      const page = await list({ prefix: 'snap/', cursor });
      for (const b of page.blobs) out.add(b.pathname.split('/')[1]);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return [...out];
  },
};
function need() { if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('Blob storage is not connected to this Vercel project.'); }

export const saveSnapshot = (date, type, rows) => io.write(`snap/${date}/${type}.json`, JSON.stringify(rows));
export const listDates = async () => (await io.dirs()).filter(isDate).sort().reverse();

// Missing reports come back as [] so pages work with whatever was uploaded that day.
export async function loadDay(date) {
  const entries = await Promise.all(Object.keys(TYPES).map(async (t) => {
    const text = date ? await io.read(`snap/${date}/${t}.json`) : null;
    return [t, text ? JSON.parse(text) : []];
  }));
  return Object.fromEntries(entries);
}

// Most recent uploaded Keyword Planner file, used by Live pages until Google grants Basic API access.
export async function latestPlanner() {
  for (const date of await listDates()) {
    const text = await io.read(`snap/${date}/planner.json`);
    if (text) return { date, rows: JSON.parse(text) };
  }
  return null;
}
