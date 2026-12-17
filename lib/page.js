// Reads a public landing page so the agents work from what the page actually says.
// Hostnames only: IP literals and local names are refused so the server can't be pointed at internal addresses.
// shortcut: no DNS-resolution check (a public name pointing at a private IP gets through); add one if this opens beyond the team login.
const BLOCKED = /^(localhost|.*\.local|.*\.internal|[\d.]+|\[.*\])$/i;

export function safeUrl(raw) {
  const s = String(raw ?? '').trim();
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || BLOCKED.test(u.hostname) || u.username || u.password) return null;
  u.hash = '';
  return u.toString();
}

const ENT = { '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&rsquo;': "'", '&lsquo;': "'", '&ndash;': '–', '&mdash;': '—', '&lt;': '<', '&gt;': '>' };
const clean = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&[#\w]+;/g, (e) => ENT[e] ?? ' ').replace(/\s+/g, ' ').trim();

export function pageText(html) {
  const all = (re) => [...html.matchAll(re)].map((m) => clean(m[1])).filter(Boolean);
  const meta = html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)/i)?.[1] || '';
  const body = html.replace(/<(script|style|noscript|svg|nav|footer)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  return { title: all(/<title[^>]*>([\s\S]*?)<\/title>/gi)[0] || '', description: clean(meta), headings: all(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi).slice(0, 30), text: clean(body).slice(0, 6000) };
}

export async function readPage(raw) {
  let url = safeUrl(raw);
  for (let hop = 0; hop < 5 && url; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; PPC-Tracker/1.0)', accept: 'text/html' } })
      .catch((e) => { throw new Error(`Couldn't open ${url}: ${e.name === 'TimeoutError' ? 'the page took too long' : e.message}`); });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { url = safeUrl(new URL(res.headers.get('location'), url)); continue; }
    if (!res.ok) throw new Error(`${url} answered ${res.status}. Check the address, or the site may block automated visits.`);
    if (!/html/i.test(res.headers.get('content-type') || '')) throw new Error(`${url} is not a web page.`);
    const page = pageText(await res.text());
    if (!page.text && !page.title) throw new Error(`${url} has no readable text (it may be built entirely with JavaScript).`);
    return { url, ...page };
  }
  throw new Error(url ? 'Too many redirects.' : 'Enter a public web address, e.g. https://example.com/product.');
}
