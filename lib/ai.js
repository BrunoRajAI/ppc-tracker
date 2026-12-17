// AI summary through OpenRouter. Deterministic numbers come from the app; the model only interprets them.
export const aiConfigured = () => Boolean(process.env.OPENROUTER_API_KEY);

const SYSTEM = `You are a senior PPC analyst. You get Google Ads figures as JSON. Write a short briefing for a PPC manager in exactly these sections:
What happened
Why it matters
What to do next
Under each heading write 2-4 lines, each starting with "- ". Quote numbers only from the data, never invent figures, competitor spend or bids.
Say "likely" when a cause is a guess. Plain text only: no markdown symbols other than "- ", no preamble.
Format money with the currency symbol and 2 decimals (e.g. $610.08). Fields named is, lostRank, overlap, above, top, absTop, outrank are fractions: write 0.438 as 43.8%.
dailyBudget is per day; spend/cost fields are totals for the whole period, so never compare them directly. Compare spend with dailyBudget × days when days is given.`;

export async function ask(system, user, maxTokens = 700) {
  if (!aiConfigured()) throw new Error('OPENROUTER_API_KEY is not set in Vercel.');
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'content-type': 'application/json', 'X-Title': 'PPC Tracker' },
    body: JSON.stringify({
      // Second model is OpenRouter's router, used if the first is unavailable.
      models: [process.env.OPENROUTER_MODEL || 'anthropic/claude-haiku-4.5', 'openrouter/auto'],
      provider: { data_collection: 'deny' }, // same rule as Dashboard OS: no providers that train on prompts
      max_tokens: maxTokens,
      temperature: 0.2,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${data.error?.message || res.statusText}`);
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('The model returned an empty answer.');
  return { text, model: data.model };
}

export const summarize = (topic, facts) => ask(SYSTEM, `${topic}\n\n${JSON.stringify(facts)}`);

// Pulls the JSON array out of a model answer (models sometimes wrap it in prose or a code fence).
export function jsonArray(text) {
  const a = text.indexOf('['), b = text.lastIndexOf(']');
  try { const v = JSON.parse(text.slice(a, b + 1)); if (Array.isArray(v)) return v; } catch {}
  throw new Error('The model answer could not be read. Try again.');
}

// "Heading\n- point\n- point" → [{ title, points: [] }]
export function sections(text) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const line = raw.trim().replace(/^#+\s*|\*\*/g, '');
    if (!line) continue;
    if (/^[-•*]\s+/.test(line)) (out.at(-1) || out[out.push({ title: '', points: [] }) - 1]).points.push(line.replace(/^[-•*]\s+/, ''));
    else out.push({ title: line.replace(/:$/, ''), points: [] });
  }
  return out.filter((s) => s.title || s.points.length);
}

// Rounds numbers and drops empty fields so the prompt stays small.
export const compact = (rows, max = 40) => rows.slice(0, max).map((r) =>
  Object.fromEntries(Object.entries(r).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v])));
