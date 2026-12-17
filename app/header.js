import Link from 'next/link';
import { logout } from './actions.js';

// Plain GET form: switching day is just a URL, so views are bookmarkable and need no client JS.
export const Mark = () => (
  <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="12" width="4" height="9" rx="2" /><rect x="10" y="7" width="4" height="14" rx="2" /><rect x="17" y="3" width="4" height="18" rx="2" />
  </svg>
);

export default function Header({ dates = [], date, action = '/', title, active = 'uploads', children }) {
  const tab = (key, href, label) => <Link href={href} className={active === key ? 'on' : ''} aria-current={active === key ? 'page' : undefined}>{label}</Link>;
  return (
    <header className="top">
      <Link href="/live" className="brand" aria-label="PPC Tracker"><Mark /><span>PPC Tracker</span></Link>
      <nav className="nav" aria-label="Sections">{tab('live', '/live', 'Live')}{tab('paid', '/paid', 'Paid · GA4')}{tab('ideas', '/ideas', 'Keyword ideas')}{tab('uploads', '/', 'Uploads')}</nav>
      {title && <span className="crumb" title={title}>{title}</span>}
      {children}
      {dates.length > 0 && (
        <form method="get" action={action} className="filters">
          <select name="date" defaultValue={date} aria-label="Report date">
            {dates.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <button type="submit">View</button>
        </form>
      )}
      <form action={logout} className={`out${dates.length || children ? '' : ' push'}`}><button className="ghost">Log out</button></form>
    </header>
  );
}

export const ErrorBox = ({ error }) => <div className="error" role="alert"><strong>Something went wrong</strong><span>{error.message}</span></div>;

// Arrow + signed change; `good` says whether going up is good (spend up is not, impression share up is).
export const Delta = ({ d, fmt, good = 'up' }) => {
  if (d == null) return null;
  const up = d > 0;
  return <small className={(up === (good === 'up')) ? 'up' : 'down'}> {up ? '▲' : '▼'} {fmt(Math.abs(d))}</small>;
};
