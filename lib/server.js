// Shared server helpers for the /api functions.
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';

export const BUCKET = 'notes';
export const MAX_BYTES = (Number(process.env.MAX_FILE_MB) || 20) * 1024 * 1024;

export const fail = (status, message) => Object.assign(new Error(message), { status });

const need = (k) => process.env[k] || (() => { throw fail(503, `Backend not configured: ${k} is missing on this deployment. See README → Setup.`); })();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
let _anon, _admin;

// anon  → reads only; RLS limits it to approved + public notes.
// admin → service role; server-side writes only. Never sent to the browser.
export const anon = () => (_anon ??= createClient(need('SUPABASE_URL'), need('SUPABASE_ANON_KEY'), opts));
export const admin = () => (_admin ??= createClient(need('SUPABASE_URL'), need('SUPABASE_SERVICE_ROLE_KEY'), opts));

// Wraps a handler: method check, no-store, JSON errors (never leaks internals).
export const route = (method, fn) => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== method) return res.status(405).json({ error: `${method} only` });
  try {
    await fn(req, res);
  } catch (e) {
    if (!e.status) console.error(e);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Server error. Try again.' });
  }
};

// Vercel overwrites x-forwarded-for, so the first hop is the real client IP.
// Hashed (with a server secret as salt) so raw IPs are never stored.
export const ipHash = (req) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  return createHash('sha256').update(ip + need('SUPABASE_SERVICE_ROLE_KEY')).digest('hex');
};

export const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

// Cloudflare Turnstile. Only enforced when TURNSTILE_SECRET_KEY is set.
export async function captchaOk(token, req) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: String(token), remoteip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() }),
  });
  return (await r.json()).success === true;
}
