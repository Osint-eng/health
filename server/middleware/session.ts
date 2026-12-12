import crypto from 'crypto';
import type { Request, Response } from 'express';
import { SESSION_SIGNING_SECRET } from '../config/constants.ts';

export interface SessionContext {
  sessionId: string;
  sessionToken: string;
}

export function signValue(payload: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySignedValue(token: string): string | null {
  if (!token || typeof token !== 'string') return null;
  const lastDot = token.lastIndexOf('.');
  if (lastDot <= 0) return null;
  const payload = token.slice(0, lastDot);
  const sig = token.slice(lastDot + 1);
  const expected = crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return payload;
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

export function resolveSessionContext(
  req: Request,
  res?: Response,
  createIfMissing = true
): SessionContext | null {
  const cookies = parseCookies(req);
  const cookieToken = cookies['arogya_sid'];
  const headerToken = typeof req.headers['x-session-token'] === 'string' ? req.headers['x-session-token'] : '';

  const candidateToken = cookieToken || headerToken;
  if (candidateToken) {
    const verified = verifySignedValue(candidateToken);
    if (verified && verified.startsWith('sess_')) {
      if (res) {
        res.setHeader('X-Session-Token', candidateToken);
      }
      return { sessionId: verified, sessionToken: candidateToken };
    }
  }

  if (!createIfMissing) return null;

  const newSid = 'sess_' + crypto.randomUUID();
  const signedToken = signValue(newSid);
  if (res) {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieAttrs = isHttps
      ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=2592000'
      : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000';
    res.setHeader('Set-Cookie', `arogya_sid=${encodeURIComponent(signedToken)}; ${cookieAttrs}`);
    res.setHeader('X-Session-Token', signedToken);
  }
  return { sessionId: newSid, sessionToken: signedToken };
}
