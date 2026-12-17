// Signed session cookie: "<expiryMs>.<hmacHex>". Web Crypto so it runs in proxy and server actions alike.
export const COOKIE = 'ppc_session';
export const MAX_AGE = 60 * 60 * 12; // 12h

const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => new Uint8Array((hex.match(/../g) || []).map((h) => parseInt(h, 16)));

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must be set (32+ chars)');
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function createToken(now = Date.now()) {
  const exp = String(now + MAX_AGE * 1000);
  return `${exp}.${toHex(await crypto.subtle.sign('HMAC', await key(), enc.encode(exp)))}`;
}

export async function verifyToken(token, now = Date.now()) {
  const [exp, sig] = String(token || '').split('.');
  if (!exp || !sig || !(Number(exp) > now)) return false;
  return crypto.subtle.verify('HMAC', await key(), fromHex(sig), enc.encode(exp));
}
