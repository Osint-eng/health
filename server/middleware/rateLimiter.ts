import type { NextFunction, Request, Response } from 'express';

const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_WINDOW_MS = 60000;
const RATE_LIMIT_MAX_REQUESTS = 100;

export const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const ADMIN_LOGIN_MAX_FAILURES = 5;
export const adminLoginAttempts = new Map<
  string,
  { failures: number; windowExpiresAt: number; lockedUntil: number }
>();

export function pruneExpiredRateLimits(now = Date.now()): void {
  for (const [key, entry] of rateLimitMap.entries()) {
    if (now > entry.resetTime) {
      rateLimitMap.delete(key);
    }
  }
  for (const [key, entry] of adminLoginAttempts.entries()) {
    if (now > entry.windowExpiresAt && now > entry.lockedUntil) {
      adminLoginAttempts.delete(key);
    }
  }
}

setInterval(() => pruneExpiredRateLimits(), RATE_LIMIT_WINDOW_MS).unref();

export function rateLimiter(req: Request, res: Response, next: NextFunction): void {
  // Inside app.use('/api', ...), req.path has NO '/api' prefix.
  // Allow only safe read-only public catalog/session-init GETs without throttling;
  // rate-limit /conversations, /admin/*, /tools/*, /health?probe=1, and all mutations.
  const isSafePublicGet =
    req.method === 'GET' &&
    (req.path.startsWith('/library') ||
      req.path.startsWith('/sources') ||
      req.path === '/emergency/contacts' ||
      req.path === '/me' ||
      (req.path === '/health' && req.query.probe !== '1' && req.query.live !== '1'));
  if (isSafePublicGet) {
    return next();
  }

  const ipKey = String(req.ip || req.socket.remoteAddress || '127.0.0.1');
  const now = Date.now();
  if (rateLimitMap.size > 1000) {
    pruneExpiredRateLimits(now);
  }

  const entry = rateLimitMap.get(ipKey);
  if (!entry || now > entry.resetTime) {
    rateLimitMap.set(ipKey, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return next();
  }

  entry.count++;
  if (entry.count > RATE_LIMIT_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Too many requests. Please wait a moment before sending another query.',
      retry_after_seconds: Math.ceil((entry.resetTime - now) / 1000),
    });
    return;
  }
  next();
}
