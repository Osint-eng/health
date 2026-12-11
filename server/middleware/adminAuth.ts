import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { MIN_ADMIN_TOKEN_LENGTH } from '../config/constants.ts';
import { db } from '../storage/store.ts';
import { signValue, verifySignedValue } from './session.ts';

if (
  process.env.ADMIN_TOKEN &&
  process.env.ADMIN_TOKEN.trim().length > 0 &&
  process.env.ADMIN_TOKEN.trim().length < MIN_ADMIN_TOKEN_LENGTH
) {
  console.warn(`[Security] ADMIN_TOKEN is shorter than ${MIN_ADMIN_TOKEN_LENGTH} characters and will be rejected.`);
}

export function isAdminConfiguredFromEnv(): boolean {
  return Boolean(process.env.ADMIN_TOKEN && process.env.ADMIN_TOKEN.trim().length >= MIN_ADMIN_TOKEN_LENGTH);
}

export function constantTimeTokenMatch(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function verifyRawAdminSecret(candidate: string): boolean {
  if (!candidate || typeof candidate !== 'string') return false;
  const trimmedCandidate = candidate.trim();
  if (trimmedCandidate.length < MIN_ADMIN_TOKEN_LENGTH) return false;
  const envSecret = process.env.ADMIN_TOKEN?.trim();
  if (envSecret && envSecret.length >= MIN_ADMIN_TOKEN_LENGTH) {
    return constantTimeTokenMatch(trimmedCandidate, envSecret);
  }
  if (db.adminCredential) {
    const derived = crypto.scryptSync(trimmedCandidate, db.adminCredential.salt, 64);
    const stored = Buffer.from(db.adminCredential.hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  }
  return false;
}

export function issueAdminBearerToken(): string {
  const exp = Date.now() + 12 * 60 * 60 * 1000; // 12 hours
  return signValue(`adm_${exp}_${crypto.randomBytes(12).toString('hex')}`);
}

export function verifyAdminBearerToken(token: string): boolean {
  const payload = verifySignedValue(token);
  if (!payload || !payload.startsWith('adm_')) return false;
  const parts = payload.split('_');
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  return true;
}

export function extractAdminTokenFromRequest(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const xAdmin = req.headers['x-admin-token'];
  if (typeof xAdmin === 'string') {
    return xAdmin.trim();
  }
  return '';
}

export function isAdminRequestAuthorized(req: Request): boolean {
  const token = extractAdminTokenFromRequest(req);
  if (!token) return false;
  if (verifyRawAdminSecret(token)) return true;
  // Session Bearer token is only valid while either env secret OR claimed credential exists
  if ((isAdminConfiguredFromEnv() || db.adminCredential) && verifyAdminBearerToken(token)) {
    return true;
  }
  return false;
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isAdminRequestAuthorized(req)) {
    res.status(401).json({
      error: 'Admin authentication required',
      code: 'ADMIN_AUTH_REQUIRED',
      bootstrap_required: !isAdminConfiguredFromEnv() && !db.adminCredential,
    });
    return;
  }
  next();
}
