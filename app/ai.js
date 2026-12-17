import { aiConfigured, sections, summarize } from '../lib/ai.js';

// Server component: shows a button; when the URL has ?ai=1 it asks the model and renders the briefing.
// Nothing is sent to OpenRouter until someone clicks.
export default async function AiSummary({ on, href, topic, facts }) {
  if (!aiConfigured()) return null;
  if (!on) {
    return (
      <section className="ai idle">
        <div><b>AI summary</b><span className="muted">What happened, why it matters and what to do next, from the numbers on this page.</span></div>
        <a className="btn" href={href}>✦ Summarize</a>
      </section>
    );
  }
  let result, error;
  try { result = await summarize(topic, facts); } catch (e) { error = e; }
  return (
    <section className="ai" aria-live="polite">
      <header><b>✦ AI summary</b>{result && <span className="muted">{result.model} · based only on the figures shown</span>}</header>
      {error ? <p className="error">{error.message}</p> : (
        <div className="ai-grid">
          {sections(result.text).map((s, i) => (
            <div key={i}>{s.title && <h3>{s.title}</h3>}<ul>{s.points.map((p, j) => <li key={j}>{p}</li>)}</ul></div>
          ))}
        </div>
      )}
    </section>
  );
}

// Current page URL with ?ai=1 added (drops one-off params like the upload message).
export const aiHref = (sp) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([k]) => !['ai', 'msg'].includes(k)).map(([k, v]) => [k, String(v)])), ai: '1' })}`;
