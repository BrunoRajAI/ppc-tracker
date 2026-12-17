import { login } from '../actions.js';
import { Mark } from '../header.js';

export const metadata = { title: 'Sign in · PPC Tracker' };

export default async function Login({ searchParams }) {
  const { e } = await searchParams;
  return (
    <main className="login">
      <form action={login} className="card">
        <Mark />
        <h1>Sign in</h1>
        <p className="muted">to continue to PPC Tracker</p>
        {e && <p className="error" role="alert">{e === 'config' ? 'APP_EMAIL / APP_PASSWORD are not set on the server.' : 'Wrong email or password.'}</p>}
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button type="submit">Continue</button>
      </form>
    </main>
  );
}
