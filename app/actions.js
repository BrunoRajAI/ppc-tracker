'use server';
import { createHash, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, MAX_AGE, createToken } from '../lib/session.js';

const same = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());

export async function login(formData) {
  const { APP_EMAIL, APP_PASSWORD } = process.env;
  if (!APP_EMAIL || !APP_PASSWORD) redirect('/login?e=config');
  // Evaluate both so timing doesn't reveal which field was wrong.
  const ok = [same(formData.get('email')?.toLowerCase().trim(), APP_EMAIL.toLowerCase()), same(formData.get('password'), APP_PASSWORD)].every(Boolean);
  if (!ok) redirect('/login?e=1');
  (await cookies()).set(COOKIE, await createToken(), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: MAX_AGE });
  redirect('/');
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect('/login');
}
