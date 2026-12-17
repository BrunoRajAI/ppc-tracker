import { NextResponse } from 'next/server';
import { COOKIE, verifyToken } from './lib/session.js';

export async function proxy(request) {
  if (await verifyToken(request.cookies.get(COOKIE)?.value)) return NextResponse.next();
  return NextResponse.redirect(new URL('/login', request.url));
}

// Everything except the login page and Next's static assets requires a session.
export const config = { matcher: ['/((?!login|_next/|favicon.ico).*)'] };
