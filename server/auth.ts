import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { dbStore } from './store.ts';

const ADMIN_CREDENTIAL_KEY = 'admin_credential';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

interface StoredAdminCredential {
  salt: string;
  hash: string;
  claimedAt: string;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function issueSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + TOKEN_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');

  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

export async function getAuthMode(): Promise<'env' | 'claimed' | 'unclaimed'> {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return 'env';
  }
  const stored = (await dbStore.getSetting(ADMIN_CREDENTIAL_KEY)) as StoredAdminCredential | null;
  if (stored?.hash && stored?.salt) {
    return 'claimed';
  }
  return 'unclaimed';
}

export async function claimInitialAdminPassword(password: string): Promise<string> {
  const mode = await getAuthMode();
  if (mode !== 'unclaimed') {
    throw new Error('La clave de administrador ya fue configurada.');
  }
  if (!password || password.trim().length < 4) {
    throw new Error('La clave debe tener al menos 4 caracteres.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password.trim(), salt);
  await dbStore.setSetting(ADMIN_CREDENTIAL_KEY, {
    salt,
    hash,
    claimedAt: new Date().toISOString(),
  });
  return issueSessionToken();
}

export async function verifyAdminLogin(password: string): Promise<string | null> {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return safeEqual(password.trim(), envPass) ? issueSessionToken() : null;
  }
  const stored = (await dbStore.getSetting(ADMIN_CREDENTIAL_KEY)) as StoredAdminCredential | null;
  if (!stored?.hash || !stored?.salt) return null;
  const candidate = hashPassword(password.trim(), stored.salt);
  return safeEqual(candidate, stored.hash) ? issueSessionToken() : null;
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Sesión administrativa requerida.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!verifySessionToken(token)) {
    return res.status(401).json({ error: 'Sesión expirada o inválida.' });
  }
  next();
}
